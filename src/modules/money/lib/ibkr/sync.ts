import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { failed } from "@/lib/problems/report";
import { open, seal } from "@/lib/secrets";
import {
  accountBalances,
  accounts,
  brokerConnections,
  holdingDays,
  holdings,
  investmentFlows,
  trades,
} from "@/modules/money/db/schema";
import { fetchStatement, FlexError, type FlexStatement } from "@/modules/money/lib/ibkr/flex";

const context = (userId: string) => `ibkr:${userId}`;

export async function saveConnection(
  userId: string,
  input: { token: string; queryId: string; expiresOn: string },
) {
  const set = {
    tokenEncrypted: seal(input.token, context(userId)),
    queryId: input.queryId,
    expiresOn: input.expiresOn,
    lastError: null,
  };
  await db
    .insert(brokerConnections)
    .values({ userId, ...set })
    .onConflictDoUpdate({ target: brokerConnections.userId, set });
}

/** Fetches one person's report and stores it. Problems are kept for them to see. */
export async function syncBroker(userId: string): Promise<{ ok: boolean; error?: string }> {
  const [connection] = await db.select().from(brokerConnections).where(eq(brokerConnections.userId, userId));
  if (!connection) return { ok: false, error: "IBKR isn't connected." };
  let error: string | null = null;
  try {
    const token = open(connection.tokenEncrypted, context(userId));
    for (const statement of await fetchStatement(token, connection.queryId)) {
      await storeStatement(userId, statement);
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
    .where(eq(brokerConnections.userId, userId));
  return error ? { ok: false, error } : { ok: true };
}

/** Everyone's, one after another. One person's failure stops nobody else's. */
export async function syncAllBrokers() {
  const rows = await db.select({ userId: brokerConnections.userId }).from(brokerConnections);
  let failed = 0;
  for (const { userId } of rows) if (!(await syncBroker(userId)).ok) failed++;
  return { connections: rows.length, failed };
}

/** Holdings are replaced, and kept by day; trades and cash are added once each. */
export async function storeStatement(userId: string, s: FlexStatement) {
  await db.transaction(async (tx) => {
    const [account] = await tx
      .insert(accounts)
      .values({
        userId,
        name: `IBKR ${s.accountId.slice(-4)}`,
        kind: "investment",
        currency: s.currency,
        brokerAccountId: s.accountId,
      })
      .onConflictDoUpdate({
        target: [accounts.userId, accounts.brokerAccountId],
        set: { currency: s.currency },
      })
      .returning({ id: accounts.id });
    const own = { userId, accountId: account.id };

    if (s.values.length) {
      // A day can only be written once per statement.
      const byDay = new Map(s.values.map((v) => [v.day, v.value]));
      await tx
        .insert(accountBalances)
        .values([...byDay].map(([day, balance]) => ({ ...own, day, balance })))
        .onConflictDoUpdate({
          target: [accountBalances.accountId, accountBalances.day],
          set: { balance: sql`excluded.balance`, setAt: sql`now()` },
        });
    }
    if (s.positions) {
      await tx.delete(holdings).where(eq(holdings.accountId, account.id));
      if (s.positions.length) {
        await tx.insert(holdings).values(s.positions.map((p) => ({ ...own, ...p })));
        await tx
          .insert(holdingDays)
          .values(
            s.positions.map(({ externalId, day, quantity, price, fxToAccount }) => ({
              ...own,
              externalId,
              day,
              quantity,
              price,
              fxToAccount,
            })),
          )
          .onConflictDoUpdate({
            target: [holdingDays.accountId, holdingDays.externalId, holdingDays.day],
            set: {
              quantity: sql`excluded.quantity`,
              price: sql`excluded.price`,
              fxToAccount: sql`excluded.fx_to_account`,
            },
          });
      }
    }
    if (s.trades.length) {
      await tx.insert(trades).values(s.trades.map((t) => ({ ...own, ...t }))).onConflictDoNothing();
    }
    if (s.flows.length) {
      await tx.insert(investmentFlows).values(s.flows.map((f) => ({ ...own, ...f }))).onConflictDoNothing();
    }
  });
}
