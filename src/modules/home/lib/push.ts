import "server-only";
import { sendNotification, WebPushError } from "web-push";
import { and, eq, exists, isNotNull, isNull, ne, notExists, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { holdOn, type Tx } from "@/lib/db/hold";
import { profiles } from "@/lib/db/schema";
import { report } from "@/lib/problems/report";
import { homeSettings, masterySkills, pushMessages, pushSubscriptions, skillCheckins } from "@/modules/home/db/schema";
import type { Message } from "./messages";
import { dueReminder } from "./reminder";

type Kind = typeof pushMessages.$inferSelect.kind;

function vapid() {
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey, VAPID_SUBJECT: subject } = process.env;
  return publicKey && privateKey && subject ? { publicKey, privateKey, subject } : null;
}

/** What a browser needs to subscribe; null when this server can't send. */
export const pushPublicKey = () => vapid()?.publicKey ?? null;

/** `tag`: a newer message of the same kind takes the place of an older one. */
export type Note = Message & { tag: string; hours: number };
type Send = (userId: string, keys: NonNullable<ReturnType<typeof vapid>>, note: Note) => Promise<number>;

const CHECK_IN: Note = {
  title: "How did today go?",
  body: "Confirm the hours you put in. It takes about 10 seconds.",
  url: "/home/check-in",
  tag: "check-in",
  // Worth nothing the next morning.
  hours: 3,
};

const deliver: Send = async (userId, keys, { hours, ...payload }) => {
  const devices = await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));
  const sent = await Promise.all(
    devices.map(async (d) => {
      try {
        await sendNotification(
          { endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } },
          JSON.stringify(payload),
          { vapidDetails: keys, TTL: hours * 3600, timeout: 10_000 },
        );
        return 1;
      } catch (err) {
        const status = err instanceof WebPushError ? err.statusCode : null;
        // The app was removed or notifications were turned off on that device.
        if (status === 404 || status === 410) {
          await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, d.endpoint));
        } else {
          report("Reminder: sending the notification", err, { userId });
        }
        return 0;
      }
    }),
  );
  return sent.reduce<number>((a, b) => a + b, 0);
};

/** The most messages anyone gets in a day, the evening reminder included. */
export const MOST_A_DAY = 2;

const row = (userId: string, kind: Kind, key: string) =>
  and(eq(pushMessages.userId, userId), eq(pushMessages.kind, kind), eq(pushMessages.key, key));

export async function dealtWith(userId: string, kind: Kind, key: string): Promise<boolean> {
  return (await db.select({ key: pushMessages.key }).from(pushMessages).where(row(userId, kind, key))).length > 0;
}

async function dayIsFull(userId: string, day: string, from: Pick<Tx, "select"> = db): Promise<boolean> {
  const sent = await from
    .select({ key: pushMessages.key })
    .from(pushMessages)
    .where(and(eq(pushMessages.userId, userId), eq(pushMessages.day, day), eq(pushMessages.sent, true)));
  return sent.length >= MOST_A_DAY;
}

/**
 * Says something once. It is claimed before sending, so two overlapping runs
 * can't both send it, and let go when no device could be reached, to be tried
 * again. Without a note, or on a full day, it only counts as dealt with.
 */
export async function sayOnce(
  { userId, kind, key, day }: { userId: string; kind: Kind; key: string; day: string },
  note: Note | null,
  send: Send = deliver,
): Promise<boolean> {
  const keys = vapid();
  if (!keys) return false;
  const saying = await db.transaction(async (tx) => {
    // Held, or jobs that run together would each find room for one more.
    await holdOn(tx, `messages:${userId}`);
    const room = note !== null && !(await dayIsFull(userId, day, tx));
    const claimed = await tx.insert(pushMessages).values({ userId, kind, key, day, sent: room }).onConflictDoNothing().returning({ key: pushMessages.key });
    return room && claimed.length > 0;
  });
  if (!saying || !note) return false;
  if (await send(userId, keys, note)) return true;
  await db.delete(pushMessages).where(row(userId, kind, key));
  return false;
}

/** Reminds everyone whose time has come and whose day isn't confirmed yet. */
export async function sendReminders(now = new Date(), send: Send = deliver): Promise<{ due: number; reminded: number }> {
  const keys = vapid();
  if (!keys) return { due: 0, reminded: 0 };
  const people = await db
    .select({
      userId: homeSettings.userId,
      reminderMinutes: homeSettings.reminderMinutes,
      lastRemindedOn: homeSettings.lastRemindedOn,
      timezone: profiles.timezone,
    })
    .from(homeSettings)
    .innerJoin(profiles, eq(profiles.id, homeSettings.userId))
    .where(isNotNull(homeSettings.reminderMinutes));

  let [due, reminded] = [0, 0];
  for (const p of people) {
    const day = dueReminder({ ...p, reminderMinutes: p.reminderMinutes! }, now);
    if (!day) continue;
    const skills = db.select({ one: sql`1` }).from(masterySkills);
    const confirmed = db.select({ one: sql`1` }).from(skillCheckins);
    // Claimed before sending, so two overlapping runs can't both remind.
    const claimed = await db
      .update(homeSettings)
      .set({ lastRemindedOn: day })
      .where(
        and(
          eq(homeSettings.userId, p.userId),
          or(isNull(homeSettings.lastRemindedOn), ne(homeSettings.lastRemindedOn, day)),
          exists(skills.where(and(eq(masterySkills.userId, p.userId), eq(masterySkills.archived, false)))),
          notExists(
            confirmed.where(
              and(eq(skillCheckins.userId, p.userId), eq(skillCheckins.day, day), eq(skillCheckins.confirmed, true)),
            ),
          ),
        ),
      )
      .returning({ userId: homeSettings.userId });
    if (!claimed.length) continue;
    due += 1;
    // On a full day the reminder is the one that gives way: detected hours count without it.
    if (await dayIsFull(p.userId, day)) continue;
    if (await sayOnce({ userId: p.userId, kind: "check-in", key: day, day }, CHECK_IN, send)) reminded += 1;
    // Nothing got through: let the next run try again.
    else {
      await db
        .update(homeSettings)
        .set({ lastRemindedOn: p.lastRemindedOn })
        .where(eq(homeSettings.userId, p.userId));
    }
  }
  return { due, reminded };
}
