import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { accounts, moomooConnections } from "@/modules/money/db/schema";
import { BrokerDeclined, BrokerError } from "@/modules/money/lib/answers";
import { ask } from "@/modules/money/lib/moomoo/api";
import { listAccounts, readAccount } from "@/modules/money/lib/moomoo/read";
import { approveLink, finishSignin, renew, startSignin, type Pending } from "@/modules/money/lib/moomoo/signin";
import { keepSignins, type Synced } from "@/modules/money/lib/signins";

const signins = keepSignins<Pending>({ broker: "moomoo", table: moomooConnections, renew });

/** Starts a sign-in. moomoo sends the person back to `returnTo` when they've approved it. */
export const startMoomoo = async (userId: string, returnTo: string) => signins.wait(userId, await startSignin(returnTo));

export type MoomooSignin = "waiting" | "expired" | "in" | "none";

/** Whether the person is back from moomoo's page yet. */
export async function checkMoomoo(userId: string): Promise<MoomooSignin> {
  const row = await signins.find(userId);
  const pending = row && signins.pendingIn(row.pendingEncrypted, userId);
  if (!pending) return row?.tokensEncrypted ? "in" : "none";
  return pending.expiresAt > Date.now() ? "waiting" : "expired";
}

/**
 * The person is back, with what moomoo gave their browser. Only the sign-in they
 * started themselves is finished: someone else's link would otherwise put that
 * person's account here, or this person's there.
 */
export async function finishMoomoo(userId: string, back: { state: string; code: string | null }) {
  const row = await signins.find(userId);
  const pending = row && signins.pendingIn(row.pendingEncrypted, userId);
  // The page was opened again after it had worked.
  if (!pending && row?.tokensEncrypted) return;
  if (!pending || pending.state !== back.state || pending.expiresAt <= Date.now()) {
    throw new BrokerError("This isn't the moomoo sign-in you started last, or it took too long. Start again from Investments.");
  }
  try {
    if (!back.code) throw new BrokerDeclined("The sign-in was turned down on moomoo's page. Start again if you didn't mean to.");
    await signins.arrived(userId, pending.clientId, await finishSignin(pending, back.code));
  } catch (err) {
    if (err instanceof BrokerDeclined) await signins.turnedDown(userId, err.message);
    throw err;
  }
}

export const cancelMoomoo = signins.cancel;
/** Forgets the sign-in here. moomoo has no way for an app to end it there. */
export const disconnectMoomoo = signins.forget;
export const moomooPeople = signins.people;

const isHere = async (userId: string, account: string) =>
  (await db.$count(accounts, and(eq(accounts.userId, userId), eq(accounts.brokerAccountId, account)))) > 0;

/** Two tabs can be waiting for the same first update, and moomoo limits how much is asked. */
const running = new Map<string, Promise<Synced>>();

export function syncMoomoo(userId: string): Promise<Synced> {
  const already = running.get(userId);
  if (already) return already;
  const asking = signins.asking(userId, ask);
  const work = signins
    .sync(
      userId,
      () => listAccounts(asking),
      async (account, about) => {
        const { unread, empty, ...found } = await readAccount(asking, account, about);
        // moomoo's words for kinds of payment, never whose or how much, so they can be added.
        if (unread.length) console.warn("moomoo: kinds of cash record left out:", unread.slice(0, 12).join(" | "));
        // moomoo lists an account for each kind of trading, used or not.
        return empty && !(await isHere(userId, account.id)) ? null : found;
      },
    )
    .finally(() => running.delete(userId));
  running.set(userId, work);
  return work;
}

/** What a sign-in that's waiting shows on screen. Null once it's done, or was never started. */
export const waitingMoomoo = (sealed: string | null, userId: string) => {
  const pending = signins.pendingIn(sealed, userId);
  return pending && { link: approveLink(pending), expired: pending.expiresAt <= Date.now() };
};
