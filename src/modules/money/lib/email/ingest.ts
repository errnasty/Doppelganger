import { createHash, randomBytes } from "node:crypto";
import { and, eq, gte, inArray, isNotNull, isNull, lt, lte, ne, notExists, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { addDays } from "@/lib/days";
import { report } from "@/lib/problems/report";
import { accounts, emailIngestLog, inboundAddresses, transactions } from "@/modules/money/db/schema";
import { twinOf } from "@/modules/money/lib/bank-file/match";
import { convert, loadRates } from "@/modules/money/lib/fx";
import { addressTokens, TEST_MINUTES, type InboundEmail } from "@/modules/money/lib/email/message";
import { gmailConfirmation, insideForward, isBank, readAlert, type ParsedAlert } from "@/modules/money/lib/email/parsers";
import { classify } from "@/modules/money/lib/filing";
import { linkNew, moveCategory } from "@/modules/money/lib/transfers/link";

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

  let added: string | null = null;
  const outcome = await db.transaction(async (tx): Promise<Outcome> => {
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
    // Money back for a payment that was never here would only be money too much.
    const undone = booking && !twin && alert?.back ? await findUndone(tx, userId, booking) : null;
    const known = booking && (!alert?.back || undone);
    const status = twin?.sure ? "here" : reading.kind === "other" ? "ignored" : known && !twin ? "booked" : "waiting";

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
        .values({ userId, ...booking, ...undone, source: "email", externalId: `email:${email.messageId}` })
        .returning({ id: transactions.id });
      await tx.update(emailIngestLog).set({ transactionId: id }).where(eq(emailIngestLog.id, fresh.id));
      added = id;
    }
    return status;
  });
  if (added) await linkNew(userId, [added]);
  return outcome;
}

/** Also "10 May19:21", as DBS runs them together. */
const CLOCK = /(?<!\d)\d{1,2}:\d{2}(?!\d)/;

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
      // Named in full: a bare "id" in here would be the email's own.
      subject: sql<string | null>`(select l.subject from ${emailIngestLog} l where l.transaction_id = "transactions"."id" and l.status = 'booked' limit 1)`,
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

/** The payment that a reversal gives back, for its category, unless it has been given back already. */
async function findUndone(tx: Tx, userId: string, b: Booking) {
  const alike = await tx
    .select({
      amount: transactions.amount,
      originalAmount: transactions.originalAmount,
      originalCurrency: transactions.originalCurrency,
      categoryId: transactions.categoryId,
      needsReview: transactions.needsReview,
      filedByApp: transactions.filedByApp,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.accountId, b.accountId),
        gte(transactions.day, addDays(b.day, -1)),
        lte(transactions.day, addDays(b.day, 1)),
        sql`lower(${transactions.merchant}) = lower(${b.merchant})`,
      ),
    );
  const size = (t: { amount: number; originalAmount: number | null }) => Math.round(Math.abs(t.originalAmount ?? t.amount) * 100);
  const same = alike.filter((t) => size(t) === size(b) && t.originalCurrency === b.originalCurrency);
  const paid = same.filter((t) => t.amount < 0);
  if (paid.length <= same.length - paid.length) return null;
  const { categoryId, needsReview, filedByApp } = paid[0];
  // To the cent what was taken off, even where that was an estimate.
  return { categoryId, needsReview, filedByApp, amount: -paid[0].amount };
}

/**
 * Reads again the emails that wait although their bank said they were a move
 * between own accounts: one the app has since learned to read, or whose account
 * has been added since. Anything else that waits is for its owner to answer.
 */
export async function rereadMoves(): Promise<number> {
  const waiting = await db
    .select()
    .from(emailIngestLog)
    .where(and(eq(emailIngestLog.status, "waiting"), isNull(emailIngestLog.transactionId), sql`${emailIngestLog.excerpt} ~* ${"own\\s+account"}`));
  let booked = 0;
  for (const w of waiting) {
    // One that can't be read doesn't keep the others waiting.
    const moved = await rereadMove(w).catch((err) => {
      report("Reading a bank email again", err, { userId: w.userId });
      return false;
    });
    booked += Number(moved);
  }
  return booked;
}

async function rereadMove(w: typeof emailIngestLog.$inferSelect): Promise<boolean> {
  const reading = readAlert({
    to: [],
    from: w.sender,
    subject: w.subject,
    messageId: w.messageId,
    sent: w.receivedAt.toISOString().slice(0, 10),
    text: w.excerpt ?? "",
  });
  if (reading.kind !== "alert" || !reading.alert.own) return false;
  const booking = await prepare(w.userId, reading.alert);
  if (!booking) {
    // Neither account is known. What was read helps its owner to say.
    await db.update(emailIngestLog).set({ parsed: reading.alert }).where(and(eq(emailIngestLog.id, w.id), eq(emailIngestLog.status, "waiting")));
    return false;
  }
  const added = await db.transaction(async (tx) => {
    const twin = await findTwin(tx, w.userId, booking, w.subject);
    if (twin && !twin.sure) return null;
    const [mine] = await tx
      .update(emailIngestLog)
      .set({ status: twin ? "here" : "booked", parsed: reading.alert, excerpt: null, transactionId: twin?.id ?? null })
      .where(and(eq(emailIngestLog.id, w.id), eq(emailIngestLog.status, "waiting")))
      .returning({ id: emailIngestLog.id });
    if (!mine || twin) return null;
    const [{ id }] = await tx
      .insert(transactions)
      // As of when it came: a balance set since has counted it.
      .values({ userId: w.userId, ...booking, source: "email", externalId: `email:${w.messageId}`, createdAt: w.receivedAt })
      .returning({ id: transactions.id });
    await tx.update(emailIngestLog).set({ transactionId: id }).where(eq(emailIngestLog.id, w.id));
    return id;
  });
  if (!added) return false;
  await linkNew(w.userId, [added]);
  return true;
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
async function prepare(userId: string, told: ParsedAlert) {
  const mine = await accountFor(userId, told.last4);
  // Only the account it went to may be in the app. It's the same move from there.
  const there = !mine && told.own ? await accountFor(userId, told.other4 ?? null) : null;
  const account = mine ?? there;
  if (!account) return null;
  const alert = there ? { ...told, amount: -told.amount, description: `From the account ending ${told.last4 ?? "?"}` } : told;
  const foreign = alert.currency !== account.currency;
  const amount = foreign
    ? convert(alert.amount, alert.currency, account.currency, await loadRates())
    : alert.amount;
  if (amount === null) return null;
  const said = await classify(userId, alert.description, alert.amount, alert);
  const { merchant } = said;
  // The bank itself says it's a move between the person's own accounts.
  const categoryId = alert.own ? await moveCategory(userId) : said.categoryId;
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
    filedByApp: !alert.own && said.guessed && !foreign,
  };
}

/** The one open account a card or account ending belongs to. */
async function accountFor(userId: string, last4: string | null) {
  if (!last4) return null;
  const matches = await db
    .select({ id: accounts.id, currency: accounts.currency })
    .from(accounts)
    .where(
      and(
        eq(accounts.userId, userId),
        eq(accounts.closed, false),
        sql`${last4} = any(${accounts.last4})`,
      ),
    );
  return matches.length === 1 ? matches[0] : null;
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
