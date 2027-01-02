import "server-only";
import { cache } from "react";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { addDays, dayIn } from "@/lib/days";
import { report } from "@/lib/problems/report";
import { getTimezone, todayFor } from "@/lib/profile/timezone";
import { vitals, vitalsAsService, vitalsConfigured, VitalsError } from "@/lib/vitals/client";
import { activitiesSchema, bodySettingsSchema, worldSchema } from "@/lib/vitals/types";
import { WakingError } from "@/lib/vitals/memory";
import { homeSettings } from "@/modules/home/db/schema";
import { getStudyTime } from "@/modules/mind";
import { compare } from "@/modules/home/lib/world/compare";
import { personOn, studyOn, valuesOf } from "@/modules/home/lib/world/standing";
import * as store from "@/modules/home/store";
import { detect } from "./detect";

/** Goes on without one source, and says so in Settings > Problems. */
export const without = (userId: string, what: string) => (err: unknown) => {
  // Asleep isn't broken: the screen asks again once it's awake.
  if (!(err instanceof WakingError)) report(`Home: ${what}`, err, { userId });
  return null;
};

const settle = cache(async (userId: string, patient: boolean) => {
  const [settings, timezone] = await Promise.all([
    vitals("/body/settings", { schema: bodySettingsSchema, patient }),
    getTimezone(userId),
  ]);
  if (settings.timezone === timezone) return { settings, moved: false };
  const body = { timezone };
  return { settings: await vitals("/body/settings", { method: "PUT", body, schema: bodySettingsSchema }), moved: true };
});

/**
 * Body's settings and whatever `read` reads, with Vitals counting days in the
 * same timezone as this app. Otherwise a morning run is filed under the day
 * before. The two almost always agree, so both are asked at once.
 */
export async function withBodySettings<T>(userId: string, patient: boolean, read: () => Promise<T>) {
  const [{ settings, moved }, first] = await Promise.all([settle(userId, patient), read()]);
  return { settings, answers: moved ? await read() : first };
}

/**
 * Brings the editable days up to date from Body and Mind, then records new
 * levels. If a source can't be read, the skills that use it are left as they are.
 */
export async function countHours(userId: string, { asService = false, patient = true } = {}) {
  const skills = await store.listSkills(userId);
  const linked = skills.filter((s) => s.sources.activities.length + s.sources.tagIds.length > 0);
  const [timezone, to] = await Promise.all([getTimezone(userId), todayFor(userId)]);
  const from = addDays(to, -store.EDITABLE_DAYS);
  if (linked.length) {
    const path = `/activities?date=${from}&until=${to}` as const;
    const wantsBody = linked.some((s) => s.sources.activities.length) && vitalsConfigured();
    const wantsMind = linked.some((s) => s.sources.tagIds.length);
    const [body, study] = await Promise.all([
      wantsBody
        ? (asService
            ? vitalsAsService(userId, path, activitiesSchema)
            : withBodySettings(userId, patient, () => vitals(path, { schema: activitiesSchema, patient })).then((r) => r.answers)
          ).catch(without(userId, "reading activities"))
        : null,
      wantsMind ? getStudyTime(userId, { from, to, timezone }).catch(without(userId, "reading study time")) : null,
    ]);
    const readable = linked.filter(
      (s) => (!s.sources.activities.length || body) && (!s.sources.tagIds.length || study),
    );
    await store.storeDetected(
      userId,
      from,
      to,
      new Map(readable.map((s) => [s.id, detect(s.sources, body?.activities ?? [], study ?? [])])),
    );
  }
  await store.recordLevels(userId, to);
}

/** Someone who has never opened Body has nothing there, which is no failure. */
const neverUsedBody = (err: unknown) => err instanceof VitalsError && err.status === 404;

/**
 * The nightly job: everyone's hours, levels and stats, kept under the day it was
 * at `at`. One person's failure doesn't stop the rest. Safe to run again.
 */
export async function snapshotEveryone(at = new Date()): Promise<{ people: number; failed: number; withoutBody: number }> {
  const people = await db
    .select({ userId: homeSettings.userId })
    .from(homeSettings)
    .innerJoin(profiles, eq(profiles.id, homeSettings.userId))
    .where(and(isNotNull(homeSettings.setUpAt), isNull(profiles.sampleOf)));
  let [failed, withoutBody] = [0, 0];
  for (const { userId } of people) {
    try {
      await countHours(userId, { asService: true });
      const [timezone, settings, body] = await Promise.all([
        getTimezone(userId),
        store.getSettings(userId),
        vitalsConfigured()
          ? vitalsAsService(userId, "/world", worldSchema).catch((err) => {
              if (neverUsedBody(err)) return null;
              withoutBody += 1;
              return without(userId, "reading the figures for Strength and Stamina")(err);
            })
          : null,
      ]);
      const day = dayIn(timezone, at);
      const person = personOn(settings, day);
      // Without a birth year and sex there is nobody to compare them with, so no number either.
      if (person) await store.saveSnapshot(userId, day, valuesOf(compare(person, body, await studyOn(userId, day, timezone)).parts));
    } catch (err) {
      failed += 1;
      report("Home: the nightly update", err, { userId });
    }
  }
  return { people: people.length, failed, withoutBody };
}
