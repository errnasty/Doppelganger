import "server-only";
import { cache } from "react";
import { isNotNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { addDays } from "@/lib/days";
import { getTimezone, todayFor } from "@/lib/profile/timezone";
import { vitals, vitalsAsService, vitalsConfigured } from "@/lib/vitals/client";
import { activitiesSchema, bodySettingsSchema, statsSchema, type BodyStats } from "@/lib/vitals/types";
import { homeSettings } from "@/modules/home/db/schema";
import { getKnowledge, getStudyTime } from "@/modules/mind";
import * as store from "@/modules/home/store";
import { detect } from "./detect";

const nothing = (what: string) => (err: unknown) => {
  console.error(`home: ${what} failed:`, err instanceof Error ? err.message : err);
  return null;
};

/**
 * Body's settings, once Vitals counts days in the same timezone as this app.
 * Otherwise a morning run is filed under the day before.
 */
export const bodySettings = cache(async (userId: string) => {
  const [settings, timezone] = await Promise.all([
    vitals("/body/settings", { schema: bodySettingsSchema }),
    getTimezone(userId),
  ]);
  if (settings.timezone === timezone) return settings;
  return vitals("/body/settings", { method: "PUT", body: { timezone }, schema: bodySettingsSchema });
});

/**
 * Brings the editable days up to date from Garmin and Mind, then records new
 * levels. If a source can't be read, the skills that use it are left as they are.
 */
export async function countHours(userId: string, { asService = false } = {}) {
  const skills = await store.listSkills(userId);
  const linked = skills.filter((s) => s.sources.activities.length + s.sources.tagIds.length > 0);
  const [timezone, to] = await Promise.all([getTimezone(userId), todayFor(userId)]);
  const from = addDays(to, -store.EDITABLE_DAYS);
  if (linked.length) {
    const path = `/activities?date=${from}&until=${to}` as const;
    const wantsGarmin = linked.some((s) => s.sources.activities.length) && vitalsConfigured();
    const wantsMind = linked.some((s) => s.sources.tagIds.length);
    const [garmin, study] = await Promise.all([
      wantsGarmin
        ? (asService
            ? vitalsAsService(userId, path, activitiesSchema)
            : bodySettings(userId).then(() => vitals(path, { schema: activitiesSchema }))
          ).catch(
            nothing("reading Garmin activities"),
          )
        : null,
      wantsMind ? getStudyTime(userId, { from, to, timezone }).catch(nothing("reading study time")) : null,
    ]);
    const readable = linked.filter(
      (s) => (!s.sources.activities.length || garmin) && (!s.sources.tagIds.length || study),
    );
    await store.storeDetected(
      userId,
      from,
      to,
      new Map(readable.map((s) => [s.id, detect(s.sources, garmin?.activities ?? [], study ?? [])])),
    );
  }
  await store.recordLevels(userId, to);
}

const trusted = (stat: { value: number | null; trusted: boolean } | undefined) =>
  stat?.trusted && stat.value !== null ? Math.round(stat.value) : null;

export const statValues = (body: BodyStats | null, knowledge: { value: number | null; trusted: boolean } | null) => ({
  strength: trusted(body?.strength),
  stamina: trusted(body?.stamina),
  knowledge: trusted(knowledge ?? undefined),
});

/** The nightly job: everyone's hours, levels and stats. One person's failure doesn't stop the rest. */
export async function snapshotEveryone(): Promise<{ people: number; failed: number; withoutBody: number }> {
  const people = await db
    .select({ userId: homeSettings.userId })
    .from(homeSettings)
    .where(isNotNull(homeSettings.setUpAt));
  let [failed, withoutBody] = [0, 0];
  for (const { userId } of people) {
    try {
      await countHours(userId, { asService: true });
      const [day, body, knowledge] = await Promise.all([
        todayFor(userId),
        vitalsConfigured() ? vitalsAsService(userId, "/stats", statsSchema).catch(nothing("reading body stats")) : null,
        getKnowledge(userId),
      ]);
      if (vitalsConfigured() && !body) withoutBody += 1;
      await store.saveSnapshot(userId, day, statValues(body, knowledge));
    } catch (err) {
      failed += 1;
      console.error("home: a nightly snapshot failed:", err);
    }
  }
  return { people: people.length, failed, withoutBody };
}
