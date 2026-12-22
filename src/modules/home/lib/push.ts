import "server-only";
import { sendNotification, WebPushError } from "web-push";
import { and, eq, exists, isNotNull, isNull, ne, notExists, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { report } from "@/lib/problems/report";
import { homeSettings, masterySkills, pushSubscriptions, skillCheckins } from "@/modules/home/db/schema";
import { dueReminder } from "./reminder";

function vapid() {
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey, VAPID_SUBJECT: subject } = process.env;
  return publicKey && privateKey && subject ? { publicKey, privateKey, subject } : null;
}

/** What a browser needs to subscribe; null when this server can't send. */
export const pushPublicKey = () => vapid()?.publicKey ?? null;

const PAYLOAD = JSON.stringify({
  title: "How did today go?",
  body: "Confirm the hours you put in. It takes about 10 seconds.",
  url: "/home/check-in",
});

async function deliver(userId: string, keys: NonNullable<ReturnType<typeof vapid>>): Promise<number> {
  const devices = await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));
  const sent = await Promise.all(
    devices.map(async (d) => {
      try {
        await sendNotification(
          { endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } },
          PAYLOAD,
          // Worth nothing the next morning.
          { vapidDetails: keys, TTL: 3 * 3600, timeout: 10_000 },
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
}

/** Reminds everyone whose time has come and whose day isn't confirmed yet. */
export async function sendReminders(now = new Date(), send = deliver): Promise<{ due: number; reminded: number }> {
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
    if (await send(p.userId, keys)) reminded += 1;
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
