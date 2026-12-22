import { randomBytes } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { accounts, emailIngestLog, inboundAddresses, transactions } from "@/modules/money/db/schema";
import { convert, loadRates } from "@/modules/money/lib/fx";
import { addressTokens, TEST_MINUTES, type InboundEmail } from "@/modules/money/lib/email/message";
import { gmailConfirmation, insideForward, isBank, readAlert } from "@/modules/money/lib/email/parsers";
import { classify } from "@/modules/money/lib/filing";

export type Outcome = "booked" | "waiting" | "ignored" | "duplicate" | "code" | "test" | "unknown-address";

/**
 * Takes in one forwarded email. The address it was sent to says whose it is.
 * Only a bank's own alert, fully understood and matched to an account, becomes
 * a transaction; anything less waits for its owner and changes no balance.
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
  const status = booking ? "booked" : reading.kind === "other" ? "ignored" : "waiting";

  return db.transaction(async (tx) => {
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
      })
      .onConflictDoNothing()
      .returning({ id: emailIngestLog.id });
    if (!fresh) return "duplicate";
    if (booking) {
      await tx
        .insert(transactions)
        .values({ userId, ...booking, source: "email", externalId: `email:${email.messageId}` });
    }
    return status;
  });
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
