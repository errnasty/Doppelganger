import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { failed } from "@/lib/problems/report";
import { open, seal } from "@/lib/secrets";
import { brokerConnections } from "@/modules/money/db/schema";
import { fetchStatement, FlexError } from "@/modules/money/lib/ibkr/flex";
import { storeStatement } from "@/modules/money/lib/statement";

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
      await storeStatement(userId, "IBKR", statement);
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
