import { eq, isNotNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { failed, report } from "@/lib/problems/report";
import { open, seal } from "@/lib/secrets";
import type { tigerConnections } from "@/modules/money/db/schema";
import { BrokerError, BrokerSignedOut, TokenRefused } from "@/modules/money/lib/answers";
import { loadRates, refreshRates, type Rates } from "@/modules/money/lib/fx";
import type { Tokens } from "@/modules/money/lib/oauth";
import { storeStatement, type BrokerName, type Statement } from "@/modules/money/lib/statement";

// Keeping people signed in to brokers that have their own page for it, and
// updating their accounts. Tiger and moomoo differ in how someone signs in and
// what they answer; from there on they are the same.

/** A token this close to its end is renewed before it's used. */
const RENEW_BEFORE = 5 * 60_000;

/** One account as read. `missing` is worded for the person, `faults` is for the log. */
export type Found = { statement: Statement; missing: string[]; faults: unknown[] };
export type Synced = { ok: boolean; error?: string };

export function keepSignins<Pending extends { clientId: string }>({
  broker,
  table,
  renew,
}: {
  broker: BrokerName;
  table: typeof tigerConnections;
  renew: (clientId: string, tokens: Tokens) => Promise<Tokens>;
}) {
  const context = (userId: string) => `${broker.toLowerCase()}:${userId}`;
  const mine = (userId: string) => eq(table.userId, userId);
  const find = async (userId: string) => (await db.select().from(table).where(mine(userId)))[0];
  const shut = (value: Tokens | Pending, userId: string) => seal(JSON.stringify(value), context(userId));
  const read = <T>(sealed: string | null | undefined, userId: string) =>
    sealed ? (JSON.parse(open(sealed, context(userId))) as T) : null;
  const set = (userId: string, values: Partial<typeof table.$inferInsert>) => db.update(table).set(values).where(mine(userId));

  /**
   * A token that works. A broker may swap the renewal token each time, so two
   * updates at once must not both renew: the row is held while one does.
   */
  async function access(userId: string, refused?: string): Promise<string> {
    const outcome = await db.transaction(async (tx) => {
      const [row] = await tx.select().from(table).where(mine(userId)).for("update");
      const tokens = read<Tokens>(row?.tokensEncrypted, userId);
      if (!tokens) return null;
      if (tokens.access !== refused && tokens.expiresAt - RENEW_BEFORE > Date.now()) return tokens.access;
      try {
        const next = await renew(row.clientId, tokens);
        await tx.update(table).set({ tokensEncrypted: shut(next, userId) }).where(mine(userId));
        return next.access;
      } catch (err) {
        if (!(err instanceof BrokerSignedOut)) throw err;
        await tx.update(table).set({ tokensEncrypted: null }).where(mine(userId));
        return null;
      }
    });
    if (!outcome) throw new BrokerSignedOut(broker);
    return outcome;
  }

  return {
    find,
    pendingIn: (sealed: string | null, userId: string) => read<Pending>(sealed, userId),

    /** Keeps a sign-in that waits for the person. A connection that already works keeps working until the new one does. */
    async wait(userId: string, pending: Pending) {
      const waiting = { pendingEncrypted: shut(pending, userId), lastError: null };
      await db
        .insert(table)
        .values({ userId, clientId: pending.clientId, ...waiting })
        .onConflictDoUpdate({ target: table.userId, set: waiting });
    },
    arrived: (userId: string, clientId: string, tokens: Tokens) =>
      set(userId, { clientId, tokensEncrypted: shut(tokens, userId), pendingEncrypted: null, lastError: null, lastNote: null }),
    turnedDown: (userId: string, why: string) => set(userId, { pendingEncrypted: null, lastError: why }),
    cancel: (userId: string) => set(userId, { pendingEncrypted: null }),

    /** Forgets the sign-in, and hands back what the broker should forget too. What was read stays. */
    async forget(userId: string) {
      const row = await find(userId);
      await db.delete(table).where(mine(userId));
      const tokens = read<Tokens>(row?.tokensEncrypted, userId);
      return tokens && { clientId: row.clientId, tokens };
    },

    /** Everyone who is signed in. */
    people: async () =>
      (await db.select({ userId: table.userId }).from(table).where(isNotNull(table.tokensEncrypted))).map((r) => r.userId),

    /** `ask` with this person's token, renewed once if the broker turns it down. */
    asking:
      <About extends unknown[]>(userId: string, ask: (access: string, ...about: About) => Promise<unknown>) =>
      async (...about: About) => {
        const now = await access(userId);
        try {
          return await ask(now, ...about);
        } catch (err) {
          if (!(err instanceof TokenRefused)) throw err;
          return await ask(await access(userId, now), ...about).catch((again) => {
            throw again instanceof TokenRefused
              ? new BrokerError(`${broker} didn't accept the sign-in. Disconnect, then connect again.`)
              : again;
          });
        }
      },

    /** Reads one person's accounts and stores them. Problems are kept for them to see. */
    async sync<Account>(
      userId: string,
      list: () => Promise<Account[]>,
      readOne: (account: Account, about: { rates: Rates; lastSync: Date | null }) => Promise<Found | null>,
    ): Promise<Synced> {
      const row = await find(userId);
      if (!row) return { ok: false, error: `${broker} isn't connected.` };
      let error: string | null = null;
      const missing = new Set<string>();
      try {
        let rates = await loadRates();
        if (rates.size < 2) {
          await refreshRates();
          rates = await loadRates();
        }
        for (const account of await list()) {
          const found = await readOne(account, { rates, lastSync: row.lastSyncAt });
          if (!found) continue;
          await storeStatement(userId, broker, found.statement);
          found.missing.forEach((part) => missing.add(part));
          found.faults.forEach((fault) => report(`${broker}: part of an account`, fault, { userId }));
        }
      } catch (err) {
        error = err instanceof BrokerError ? err.message : await failed(broker, err, `Couldn't read your ${broker} account`, userId);
      }
      const note = missing.size ? `${broker} didn't send ${[...missing].join("; ")}. Everything else is up to date.` : null;
      await set(userId, error ? { lastError: error } : { lastError: null, lastNote: note, lastSyncAt: sql`now()` as unknown as Date });
      return error ? { ok: false, error } : { ok: true };
    },
  };
}
