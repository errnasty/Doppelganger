import { tigerConnections } from "@/modules/money/db/schema";
import { BrokerDeclined, BrokerError } from "@/modules/money/lib/answers";
import { keepSignins } from "@/modules/money/lib/signins";
import { ask } from "@/modules/money/lib/tiger/api";
import { listAccounts, readAccount } from "@/modules/money/lib/tiger/read";
import { checkSignin, renew, revoke, startSignin, type Pending } from "@/modules/money/lib/tiger/signin";

const signins = keepSignins<Pending & { clientId: string }>({ broker: "Tiger", table: tigerConnections, renew });

/** Starts a sign-in for the person to approve. */
export async function startTiger(userId: string) {
  const { clientId, pending } = await startSignin((await signins.find(userId))?.clientId ?? null);
  await signins.wait(userId, { ...pending, clientId });
}

export type TigerSignin = { state: "waiting"; every: number } | { state: "expired" | "in" | "none" };

/** Asks Tiger whether the person has approved the sign-in. */
export async function checkTiger(userId: string): Promise<TigerSignin> {
  const row = await signins.find(userId);
  const pending = row && signins.pendingIn(row.pendingEncrypted, userId);
  if (!pending) return { state: row?.tokensEncrypted ? "in" : "none" };
  let now;
  try {
    now = await checkSignin(pending.clientId, pending);
  } catch (err) {
    if (err instanceof BrokerDeclined) await signins.turnedDown(userId, err.message);
    // Tiger being out of reach for a moment is no reason to stop waiting.
    else if (err instanceof BrokerError) return { state: "waiting", every: pending.every };
    throw err;
  }
  if (now.state === "waiting" && now.every !== pending.every) await signins.wait(userId, { ...pending, every: now.every });
  if (now.state !== "in") return now;
  await signins.arrived(userId, pending.clientId, now.tokens);
  return { state: "in" };
}

export const cancelTiger = signins.cancel;

/** Forgets the sign-in here and at Tiger. */
export async function disconnectTiger(userId: string) {
  const had = await signins.forget(userId);
  if (had) await revoke(had.clientId, had.tokens);
}

export function syncTiger(userId: string) {
  const asking = signins.asking(userId, ask);
  return signins.sync(
    userId,
    () => listAccounts(asking),
    (account, { rates, lastSync }) => readAccount(asking, account, { rates, first: !lastSync }),
  );
}

export const tigerPeople = signins.people;

/** What a sign-in that's waiting shows on screen. Null once it's done, or was never started. */
export const waitingSignin = (sealed: string | null, userId: string) => {
  const pending = signins.pendingIn(sealed, userId);
  return pending && { code: pending.userCode, link: pending.link, filledIn: pending.filledIn, expired: pending.expiresAt <= Date.now(), every: pending.every };
};
