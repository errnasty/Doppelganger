import { createHash, randomBytes } from "node:crypto";
import { and, eq, gte, inArray, isNotNull, lt, lte, ne, notExists, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { addDays } from "@/lib/days";
import { accounts, emailIngestLog, inboundAddresses, transactions } from "@/modules/money/db/schema";
import { twinOf } from "@/modules/money/lib/bank-file/match";
import { convert, loadRates } from "@/modules/money/lib/fx";
import { addressTokens, TEST_MINUTES, type InboundEmail } from "@/modules/money/lib/email/message";
import { gmailConfirmation, insideForward, isBank, readAlert } from "@/modules/money/lib/email/parsers";
import { classify } from "@/modules/money/lib/filing";

export type Outcome = "booked" | "waiting" | "here" | "ignored" | "duplicate" | "code" | "test" | "unknown-address";

/**
 * Takes in one forwarded email. The address it was sent to says whose it is.
 * Only a bank's own alert, fully understood and matched to an account, becomes
 * a transaction; anything less waits for its owner and changes no balance. A
 * payment that is here already, from a file, by hand or in another email, isn't
 * added again.
 */
export async function ingestEmail(email: InboundEmail): Promise<Outcome> {
  const [address] = await db
    .select()
    .from(inboundAddresses)
    .where(inArray(inboundAddresses.token, addressTokens(email.to)))
    .limit(1);
  if (!address) return "unknown-address";
  const userId = address.userId;

  const confirm = gmailConfirmation(email);
  const mine = db.update(inboundAddresses);
  if (confirm) {
    await mine.set({ gmailCode: confirm.code, gmailLink: confirm.link }).where(eq(inboundAddresses.userId, userId));
    return "code";
  }
  if (isBank(email.from)) {
    await mine.set({ lastReceivedAt: sql`now()` }).where(eq(inboundAddresses.userId, userId));
  } else if (address.testStartedAt && Date.now() - address.testStartedAt.getTime() < TEST_MINUTES * 60_000) {
    const inside = insideForward(email);
    const reading = inside && isBank(inside.from) ? readAlert(inside) : null;
    await mine
      .set({ testedAt: sql`now()`, testReading: reading?.kind === "alert" ? reading.alert : null })
      .where(eq(inboundAddresses.userId, userId));
    return "test";
  }

  const reading = readAlert(email);
  const alert = reading.kind === "other" ? null : reading.alert;
  const booking = reading.kind === "alert" ? await prepare(userId, reading.alert) : null;
  const fingerprint = reading.kind === "other" ? null : fingerprintOf(email);

  return db.transaction(async (tx) => {
    // One of a person's emails at a time, so two copies can't both be the first.
    await tx.select({ userId: inboundAddresses.userId }).from(inboundAddresses).where(eq(inboundAddresses.userId, userId)).for("update");
    const [repeat] = fingerprint
      ? await tx
          .select({ messageId: emailIngestLog.messageId, transactionId: emailIngestLog.transactionId })
          .from(emailIngestLog)
          .where(and(eq(emailIngestLog.userId, userId), eq(emailIngestLog.fingerprint, fingerprint)))
          .limit(1)
      : [];
    if (repeat?.messageId === email.messageId) return "duplicate";
    // The same words with a time of day in them are the same payment. Without one,
    // they may be two alike.
    const twin = repeat
      ? { id: repeat.transactionId, sure: CLOCK.test(email.text) }
      : booking && (await findTwin(tx, userId, booking, email.subject));
    const status = twin?.sure ? "here" : reading.kind === "other" ? "ignored" : booking && !twin ? "booked" : "waiting";

    const [fresh] = await tx
      .insert(emailIngestLog)
      .values({
        userId,
        messageId: email.messageId,
        sender: email.from,
        subject: email.subject,
        status,
        parsed: alert,
        // Kept only while its owner may need to read it.
        excerpt: status === "waiting" ? email.text.slice(0, 1500) : null,
        fingerprint,
        transactionId: twin?.id ?? null,
      })
      .onConflictDoNothing()
      .returning({ id: emailIngestLog.id });
    if (!fresh) return "duplicate";
    if (booking && status === "booked") {
      const [{ id }] = await tx
        .insert(transactions)
        .values({ userId, ...booking, source: "email", externalId: `email:${email.messageId}` })
        .returning({ id: transactions.id });
      await tx.update(emailIngestLog).set({ transactionId: id }).where(eq(emailIngestLog.id, fresh.id));
    }
    return status;
  });
}

const CLOCK = /\b\d{1,2}:\d{2}\b/;

/** The email's words, whatever was done to the spaces between them on the way. */
const fingerprintOf = (email: InboundEmail) =>
  createHash("sha256").update(email.text.toLowerCase().replace(/\s+/g, " ").trim()).digest("base64url");

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Booking = NonNullable<Awaited<ReturnType<typeof prepare>>>;

/** The payment this alert is about, if the account has it. Each answers for one alert only. */
async function findTwin(tx: Tx, userId: string, b: Booking, subject: string) {
  // A file being imported into the account finishes first, as `importStatement` holds it too.
  await tx.select({ id: accounts.id }).from(accounts).where(eq(accounts.id, b.accountId)).for("update");
  const held = await tx
    .select({
      id: transactions.id,
      day: transactions.day,
      amount: transactions.amount,
      originalAmount: transactions.originalAmount,
      originalCurrency: transactions.originalCurrency,
      merchant: transactions.merchant,
      source: transactions.source,
      subject: sql<string | null>`(select l.subject from ${emailIngestLog} l where l.transaction_id = ${transactions.id} and l.status = 'booked' limit 1)`,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.accountId, b.accountId),
        gte(transactions.day, addDays(b.day, -1)),
        lte(transactions.day, addDays(b.day, 1)),
        notExists(
          tx
            .select({ one: sql`1` })
            .from(emailIngestLog)
            .where(and(eq(emailIngestLog.transactionId, transactions.id), eq(emailIngestLog.status, "here"))),
        ),
      ),
    );
  const original = b.originalAmount !== null && b.originalCurrency ? { amount: b.originalAmount, currency: b.originalCurrency } : null;
  return twinOf({ day: b.day, amount: b.amount, original, merchant: b.merchant, subject }, held);
}

/** Days an email's words, and what was read from them, are kept. */
export const KEEP_EMAIL_DAYS = 30;

/** Clears what old emails said. What still waits for its owner keeps the payment read from it. */
export async function forgetOldEmails(): Promise<number> {
  const cleared = await db
    .update(emailIngestLog)
    .set({ excerpt: null, parsed: sql`case when ${emailIngestLog.status} = 'waiting' then ${emailIngestLog.parsed} end` })
    .where(
      and(
        lt(emailIngestLog.receivedAt, sql`now() - make_interval(days => ${KEEP_EMAIL_DAYS})`),
        or(isNotNull(emailIngestLog.excerpt), and(isNotNull(emailIngestLog.parsed), ne(emailIngestLog.status, "waiting"))),
      ),
    )
    .returning({ id: emailIngestLog.id });
  return cleared.length;
}

/** The transaction an alert becomes, or null when no account clearly matches. */
async function prepare(userId: string, alert: Extract<ReturnType<typeof readAlert>, { kind: "alert" }>["alert"]) {
  if (!alert.last4) return null;
  const matches = await db
    .select({ id: accounts.id, currency: accounts.currency })
    .from(accounts)
    .where(
      and(
        eq(accounts.userId, userId),
        eq(accounts.closed, false),
        sql`${alert.last4} = any(${accounts.last4})`,
      ),
    );
  if (matches.length !== 1) return null;
  const [account] = matches;
  const foreign = alert.currency !== account.currency;
  const amount = foreign
    ? convert(alert.amount, alert.currency, account.currency, await loadRates())
    : alert.amount;
  if (amount === null) return null;
  const { merchant, categoryId, guessed } = await classify(userId, alert.description, alert.amount, alert.paynow);
  return {
    accountId: account.id,
    day: alert.day,
    amount: Math.round(amount * 100) / 100,
    originalAmount: foreign ? alert.amount : null,
    originalCurrency: foreign ? alert.currency : null,
    description: alert.description,
    merchant,
    categoryId,
    // A converted amount is an estimate: the bank's own rate differs a little.
    needsReview: foreign || !categoryId,
    filedByApp: guessed && !foreign,
  };
}

/** This person's forwarding address, or null when the server has none set up. */
export function forwardingAddress(token: string): string | null {
  const base = process.env.INBOUND_EMAIL_ADDRESS?.trim().toLowerCase();
  if (!base?.includes("@")) return null;
  const [local, domain] = base.split("@");
  return local ? `${local}+${token}@${domain}` : `${token}@${domain}`;
}

/** Listens for an email the person sends by hand. */
export async function startTest(userId: string) {
  await db
    .update(inboundAddresses)
    .set({ testStartedAt: sql`now()`, testedAt: null, testReading: null })
    .where(eq(inboundAddresses.userId, userId));
}

/** The person's address row, made the first time it's asked for. */
export async function ensureAddress(userId: string) {
  await db
    .insert(inboundAddresses)
    .values({ userId, token: randomBytes(10).toString("hex") })
    .onConflictDoNothing();
  const [row] = await db.select().from(inboundAddresses).where(eq(inboundAddresses.userId, userId));
  return row;
}
