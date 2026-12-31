import { eq, lt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { userSettings, visits } from "@/lib/db/schema";
import { addDays, mondayOf } from "@/lib/days";
import { todayFor } from "@/lib/profile/timezone";
import { getUserSettings } from "@/lib/settings/store";

/**
 * That someone opened the app in a week, and which tabs, for whoever runs it.
 * Only the week is kept: no day, no time and nothing of what they did.
 */
export const VISIT_TABS = ["home", "body", "mind", "money", "ask"] as const;
export type VisitTab = (typeof VISIT_TABS)[number];

const KEEP_WEEKS = 12;

export async function noteVisit(userId: string, tab: VisitTab): Promise<void> {
  const [today, { countTabs }] = await Promise.all([todayFor(userId), getUserSettings(userId)]);
  const tabs = countTabs === false ? [] : [tab];
  await db
    .insert(visits)
    .values({ userId, week: mondayOf(today), tabs })
    .onConflictDoUpdate({
      target: [visits.userId, visits.week],
      set: { tabs: sql`array(select distinct unnest(${visits.tabs} || excluded.tabs) order by 1)` },
    });
}

/** Turned off, the tabs already counted are forgotten too. */
export async function setCountTabs(userId: string, on: boolean): Promise<void> {
  await db.transaction(async (tx) => {
    const settings = { countTabs: on };
    await tx
      .insert(userSettings)
      .values({ userId, settings })
      .onConflictDoUpdate({ target: userSettings.userId, set: { settings: sql`${userSettings.settings} || ${JSON.stringify(settings)}::jsonb`, updatedAt: new Date() } });
    if (!on) await tx.update(visits).set({ tabs: [] }).where(eq(visits.userId, userId));
  });
}

export async function pruneVisits(now = new Date()): Promise<void> {
  const oldest = addDays(mondayOf(now.toISOString().slice(0, 10)), -7 * KEEP_WEEKS);
  await db.delete(visits).where(lt(visits.week, oldest));
}
