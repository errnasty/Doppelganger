import "server-only";
import { and, eq } from "drizzle-orm";
import { LATEST_CHANGELOG_ID } from "@/data/changelog";
import { db } from "@/lib/db";
import { profiles, userSettings } from "@/lib/db/schema";
import { dayIn } from "@/lib/days";
import { savePreferences } from "@/lib/preferences/account";
import { parseRecord } from "@/lib/preferences/schema";
import { getTimezone } from "@/lib/profile/timezone";
import { sampleIdFor } from "@/lib/sample/account";
import { getUserSettings } from "@/lib/settings/store";
import { FRESH_START } from "@/lib/start/state";
import { changeStart, getStart } from "@/lib/start/store";
import { seedSample as seedBody } from "@/modules/body";
import { seedSample as seedHome } from "@/modules/home";
import { seedSample as seedMind } from "@/modules/mind";
import { seedSample as seedMoney } from "@/modules/money";

const NAME = "Sam Sample";
const isTheirs = (ownId: string) => and(eq(profiles.id, sampleIdFor(ownId)), eq(profiles.sampleOf, ownId));

/** Makes a fresh sample account for someone, in place of one they had. Answers with its id. */
export async function makeSample(ownId: string): Promise<string> {
  const id = sampleIdFor(ownId);
  const [timezone, settings] = await Promise.all([getTimezone(ownId), getUserSettings(ownId)]);
  const today = dayIn(timezone);
  await db.delete(profiles).where(isTheirs(ownId));
  await db.insert(profiles).values({ id, sampleOf: ownId, displayName: NAME, timezone });
  try {
    await db.insert(userSettings).values({
      userId: id,
      settings: {
        // It should look the way they left it.
        ...(settings.preferences ? { preferences: settings.preferences } : {}),
        onboardingDone: true,
        lastSeenChangelog: LATEST_CHANGELOG_ID ?? undefined,
        start: FRESH_START,
      },
    });
    const [spanish] = await Promise.all([seedMind(id, today), seedMoney(id, today), seedBody(id, today)]);
    await seedHome(id, today, spanish);
  } catch (err) {
    await db.delete(profiles).where(isTheirs(ownId));
    throw err;
  }
  return id;
}

/** Deletes the sample account and everything in it. What they changed about the app itself stays with them. */
export async function endSample(ownId: string): Promise<void> {
  const id = sampleIdFor(ownId);
  const [settings, start] = await Promise.all([getUserSettings(id), getStart(id)]);
  const record = parseRecord(settings.preferences);
  if (record) await savePreferences(ownId, record);
  // What they learned there needn't be shown twice.
  const known = start.done.filter((id) => id === "search" || id === "tabs");
  if (known.length) await changeStart(ownId, (s) => ({ ...s, done: [...new Set([...s.done, ...known])] }));
  await db.delete(profiles).where(isTheirs(ownId));
}
