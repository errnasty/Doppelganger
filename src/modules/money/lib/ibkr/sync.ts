import { and, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { addDays } from "@/lib/days";
import { failed } from "@/lib/problems/report";
import { open, seal } from "@/lib/secrets";
import { brokerConnections } from "@/modules/money/db/schema";
import { fetchStatement, FlexError, type FlexOptions } from "@/modules/money/lib/ibkr/flex";
import { storeStatement } from "@/modules/money/lib/statement";
import { unknownCosts } from "@/modules/money/store";

const context = (userId: string) => `ibkr:${userId}`;

export async function saveConnection(
  userId: string,
  input: { token: string; queryId: string; expiresOn: string },
) {
  const set = {
    tokenEncrypted: seal(input.token, context(userId)),
    queryId: input.queryId,
    expiresOn: input.expiresOn,
    // A new report may say more about the past than the last one did.
    tradesFrom: null,
    lastError: null,
  };
  await db
    .insert(brokerConnections)
    .values({ userId, ...set })
    .onConflictDoUpdate({ target: brokerConnections.userId, set });
}

/** The connection as it was read, and not one made while IBKR was still answering for it. */
const sameAs = (c: typeof brokerConnections.$inferSelect) => and(eq(brokerConnections.userId, c.userId), eq(brokerConnections.tokenEncrypted, c.tokenEncrypted));

/** Fetches one person's report and stores it. Problems are kept for them to see. */
export async function syncBroker(userId: string): Promise<{ ok: boolean; error?: string; accounts?: string[] }> {
  const [connection] = await db.select().from(brokerConnections).where(eq(brokerConnections.userId, userId));
  if (!connection) return { ok: false, error: "IBKR isn't connected." };
  let error: string | null = null;
  const accounts: string[] = [];
  try {
    const token = open(connection.tokenEncrypted, context(userId));
    for (const statement of await fetchStatement(token, connection.queryId)) {
      await storeStatement(userId, "IBKR", statement);
      accounts.push(statement.accountId);
      const unknown = statement.positions?.filter((p) => p.cost === null).length;
      if (unknown) {
        // Counts only: what someone owns doesn't belong in the log.
        console.warn(`IBKR: no cost for ${unknown} of ${statement.positions!.length} holdings`, statement.costFields);
      }
    }
  } catch (err) {
    // IBKR's own reasons, such as an expired token, are for the person to fix.
    error = err instanceof FlexError ? err.message : await failed("IBKR", err, "Couldn't read IBKR's report", userId);
  }
  await db
    .update(brokerConnections)
    .set(error ? { lastError: error } : { lastError: null, lastSyncAt: sql`now()` })
    .where(sameAs(connection));
  return error ? { ok: false, error } : { ok: true, accounts };
}

/** The most days IBKR puts in one report, and how far back it's worth asking. */
const YEAR = 365;
const MOST_YEARS = 12;
/** Nothing earlier is left to ask for. */
const BEGINNING = "1970-01-01";

/**
 * Looks for the trades that explain a holding whose cost the report leaves out:
 * the report covers a year at most, so each year is asked for once, going back,
 * until every cost is known or there's nothing earlier. Only trades are kept. What
 * goes wrong here is tried again another day, as the connection itself works.
 */
export async function findOlderTrades(userId: string, accounts: string[], today: string, options: FlexOptions = {}): Promise<void> {
  const [connection] = await db.select().from(brokerConnections).where(eq(brokerConnections.userId, userId));
  if (!connection) return;
  const reached = (day: string) => db.update(brokerConnections).set({ tradesFrom: day }).where(sameAs(connection));
  let before = connection.tradesFrom ?? today;
  try {
    const token = open(connection.tokenEncrypted, context(userId));
    for (let i = 0; i < MOST_YEARS && before !== BEGINNING && (await unknownCosts(userId, accounts)) > 0; i++) {
      const from = addDays(before, -YEAR);
      const statements = await fetchStatement(token, connection.queryId, { ...options, days: { from, to: addDays(before, -1) } });
      for (const s of statements) await storeStatement(userId, "IBKR", { ...s, values: [], flows: [], positions: null });
      // An account that was worth nothing all year hadn't been opened.
      const active = statements.some((s) => s.trades.length || s.flows.length || s.values.some((v) => v.value));
      before = active ? from : BEGINNING;
      await reached(before);
    }
  } catch (err) {
    // A refusal of these days, when the last year's were fine, means there are none.
    if (err instanceof FlexError) return void (err.code && (await reached(BEGINNING)));
    await failed("IBKR", err, "Couldn't look for older trades", userId);
  }
}
