import { eq, isNotNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { failed, report } from "@/lib/problems/report";
import { open, seal } from "@/lib/secrets";
import { tigerConnections } from "@/modules/money/db/schema";
import { loadRates, refreshRates } from "@/modules/money/lib/fx";
import { storeStatement } from "@/modules/money/lib/statement";
import { ask as askTiger, TokenRefused } from "@/modules/money/lib/tiger/api";
import { listAccounts, readAccount, type Ask } from "@/modules/money/lib/tiger/read";
import {
  checkSignin,
  renew,
  revoke,
  startSignin,
  TigerDeclined,
  TigerError,
  TigerSignedOut,
  type Pending,
  type Tokens,
} from "@/modules/money/lib/tiger/signin";

const context = (userId: string) => `tiger:${userId}`;
/** A token this close to its end is renewed before it's used. */
const RENEW_BEFORE = 5 * 60_000;

const mine = (userId: string) => eq(tigerConnections.userId, userId);
const find = async (userId: string) => (await db.select().from(tigerConnections).where(mine(userId)))[0];
const shut = (value: Tokens | Pending, userId: string) => seal(JSON.stringify(value), context(userId));
const read = <T>(sealed: string | null, userId: string) => (sealed ? (JSON.parse(open(sealed, context(userId))) as T) : null);

/** Starts a sign-in. A connection that already works keeps working until the new one does. */
export async function startTiger(userId: string) {
  const { clientId, pending } = await startSignin((await find(userId))?.clientId ?? null);
  const set = { clientId, pendingEncrypted: shut(pending, userId), lastError: null };
  await db.insert(tigerConnections).values({ userId, ...set }).onConflictDoUpdate({ target: tigerConnections.userId, set });
}

export type TigerSignin = { state: "waiting"; every: number } | { state: "expired" | "in" | "none" };

/** Asks Tiger whether the person has approved the sign-in. */
export async function checkTiger(userId: string): Promise<TigerSignin> {
  const row = await find(userId);
  const pending = read<Pending>(row?.pendingEncrypted ?? null, userId);
  if (!pending) return { state: row?.tokensEncrypted ? "in" : "none" };
  let now;
  try {
    now = await checkSignin(row.clientId, pending);
  } catch (err) {
    if (err instanceof TigerDeclined) {
      await db.update(tigerConnections).set({ pendingEncrypted: null, lastError: err.message }).where(mine(userId));
    } else if (err instanceof TigerError) {
      // Tiger being out of reach for a moment is no reason to stop waiting.
      return { state: "waiting", every: pending.every };
    }
    throw err;
  }
  if (now.state === "waiting") {
    if (now.every !== pending.every) {
      await db.update(tigerConnections).set({ pendingEncrypted: shut({ ...pending, every: now.every }, userId) }).where(mine(userId));
    }
    return now;
  }
  if (now.state === "expired") return now;
  await db
    .update(tigerConnections)
    .set({ tokensEncrypted: shut(now.tokens, userId), pendingEncrypted: null, lastError: null, lastNote: null })
    .where(mine(userId));
  return { state: "in" };
}

export async function cancelTiger(userId: string) {
  await db.update(tigerConnections).set({ pendingEncrypted: null }).where(mine(userId));
}

/** Forgets the sign-in here and at Tiger. What was read stays. */
export async function disconnectTiger(userId: string) {
  const row = await find(userId);
  await db.delete(tigerConnections).where(mine(userId));
  const tokens = read<Tokens>(row?.tokensEncrypted ?? null, userId);
  if (tokens) await revoke(row.clientId, tokens);
}

/**
 * A token that works. Tiger swaps the renewal token each time, so two updates at
 * once must not both renew: the row is held while one does.
 */
async function accessFor(userId: string, refused?: string): Promise<string> {
  const outcome = await db.transaction(async (tx) => {
    const [row] = await tx.select().from(tigerConnections).where(mine(userId)).for("update");
    const tokens = read<Tokens>(row?.tokensEncrypted ?? null, userId);
    if (!tokens) return null;
    if (tokens.access !== refused && tokens.expiresAt - RENEW_BEFORE > Date.now()) return tokens.access;
    try {
      const next = await renew(row.clientId, tokens);
      await tx.update(tigerConnections).set({ tokensEncrypted: shut(next, userId) }).where(mine(userId));
      return next.access;
    } catch (err) {
      if (!(err instanceof TigerSignedOut)) throw err;
      await tx.update(tigerConnections).set({ tokensEncrypted: null }).where(mine(userId));
      return null;
    }
  });
  if (!outcome) throw new TigerSignedOut();
  return outcome;
}

const asking =
  (userId: string): Ask =>
  async (method, about) => {
    const access = await accessFor(userId);
    try {
      return await askTiger(method, about, access);
    } catch (err) {
      if (!(err instanceof TokenRefused)) throw err;
      return await askTiger(method, about, await accessFor(userId, access)).catch((again) => {
        throw again instanceof TokenRefused ? new TigerError("Tiger didn't accept the sign-in. Disconnect, then connect again.") : again;
      });
    }
  };

/** Reads one person's accounts and stores them. Problems are kept for them to see. */
export async function syncTiger(userId: string): Promise<{ ok: boolean; error?: string }> {
  const row = await find(userId);
  if (!row) return { ok: false, error: "Tiger isn't connected." };
  let error: string | null = null;
  const missing = new Set<string>();
  try {
    const ask = asking(userId);
    let rates = await loadRates();
    if (rates.size < 2) {
      await refreshRates();
      rates = await loadRates();
    }
    for (const account of await listAccounts(ask)) {
      const found = await readAccount(ask, account, { rates, first: !row.lastSyncAt });
      await storeStatement(userId, "Tiger", found.statement);
      found.missing.forEach((part) => missing.add(part));
      found.faults.forEach((fault) => report("Tiger: part of an account", fault, { userId }));
    }
  } catch (err) {
    error = err instanceof TigerError ? err.message : await failed("Tiger", err, "Couldn't read your Tiger account", userId);
  }
  const note = missing.size ? `Tiger didn't send ${[...missing].join("; ")}. Everything else is up to date.` : null;
  await db
    .update(tigerConnections)
    .set(error ? { lastError: error } : { lastError: null, lastNote: note, lastSyncAt: sql`now()` })
    .where(mine(userId));
  return error ? { ok: false, error } : { ok: true };
}

export const tigerPeople = async () =>
  (await db.select({ userId: tigerConnections.userId }).from(tigerConnections).where(isNotNull(tigerConnections.tokensEncrypted))).map((r) => r.userId);

/** What a sign-in that's waiting shows on screen. Null once it's done, or was never started. */
export const waitingSignin = (sealed: string | null, userId: string) => {
  const pending = read<Pending>(sealed, userId);
  return pending && { code: pending.userCode, link: pending.link, filledIn: pending.filledIn, expired: pending.expiresAt <= Date.now(), every: pending.every };
};
