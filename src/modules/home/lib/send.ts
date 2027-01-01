import "server-only";
import { and, eq, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { addDays, dayIn, daysBetween } from "@/lib/days";
import { report } from "@/lib/problems/report";
import { vitalsAsService, vitalsConfigured, VitalsError } from "@/lib/vitals/client";
import { activitiesSchema, morningSchema } from "@/lib/vitals/types";
import { homeSettings, pushSubscriptions } from "@/modules/home/db/schema";
import { plannedOn } from "@/modules/body";
import { getDueCards } from "@/modules/mind";
import * as store from "@/modules/home/store";
import { isKind } from "./activities";
import { levelAt, progress } from "./levels";
import { activityMessage, morningMessage, nextWeek, weekMessage, type WeekSkill } from "./messages";
import { dealtWith, sayOnce, type Note } from "./push";
import { lateBy, minutesInto } from "./reminder";
import { countHours } from "./sync";

/** How long the morning waits for last night's figures before going without them. */
const WAIT = 60;
/** Each look wakes Body's server, so it isn't done more often, or at night. */
const LOOK_EVERY_MINUTES = 60;
const AWAKE = { from: 6 * 60, to: 23 * 60 };
/** An older activity than this is no news. */
const NEWS_MS = 8 * 3_600_000;
/** Shorter than this, it was a tap by mistake or a walk to the bus. */
const LEAST_SECONDS = 10 * 60;
const SUNDAY_AT = 18 * 60;

export type Person = Pick<typeof homeSettings.$inferSelect, "userId" | "morningMinutes" | "trainingResult" | "weekMessage"> & { timezone: string };
type Send = Parameters<typeof sayOnce>[2];
type Ask = typeof vitalsAsService;

const isSunday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay() === 0;

/** Someone who has never opened Body has nothing there, which is no failure. */
const orNothing = (userId: string, what: string) => (err: unknown) => {
  if (!(err instanceof VitalsError && err.status === 404)) report(`Messages: ${what}`, err, { userId });
  return null;
};

export const weekSkills = (skills: store.Skill[], now: Map<string, number>, practice: Map<string, store.Practice>, today: string): WeekSkill[] =>
  skills.map((s) => {
    const done = practice.get(s.id);
    return { name: s.name, minutes: now.get(s.id) ?? 0, ...progress(s.minutes), idleDays: done ? daysBetween(done.last, today) : null };
  });

async function morning(p: Person, day: string, now: Date, ask: Ask, send: Send): Promise<boolean> {
  const late = p.morningMinutes === null ? null : lateBy(p.timezone, p.morningMinutes, now);
  if (late === null || (await dealtWith(p.userId, "morning", day))) return false;
  const body = vitalsConfigured() ? await ask(p.userId, "/morning", morningSchema).catch(orNothing(p.userId, "reading the morning")) : null;
  if (body?.readiness_coming && late < WAIT) return false;
  const message = morningMessage({
    readiness: body?.readiness ?? null,
    // Nothing is done yet this early.
    planned: await plannedOn(p.userId, day, body?.workouts ?? [], async () => []),
    cards: await getDueCards(p.userId),
  });
  return sayOnce({ userId: p.userId, kind: "morning", key: day, day }, message && note(message, "morning", 3), send);
}

const note = (message: Omit<Note, "tag" | "hours">, tag: string, hours: number): Note => ({ ...message, tag, hours });

async function afterTraining(p: Person, day: string, now: Date, ask: Ask, send: Send): Promise<boolean> {
  const time = minutesInto(p.timezone, now);
  if (!p.trainingResult || !vitalsConfigured() || time < AWAKE.from || time >= AWAKE.to) return false;
  const [turn] = await db
    .update(homeSettings)
    .set({ watchAskedAt: now })
    .where(
      and(
        eq(homeSettings.userId, p.userId),
        or(isNull(homeSettings.watchAskedAt), lt(homeSettings.watchAskedAt, new Date(now.getTime() - (LOOK_EVERY_MINUTES - 1) * 60_000))),
      ),
    )
    .returning({ userId: homeSettings.userId });
  if (!turn) return false;
  // Garmin saying no doesn't matter to someone whose activities come another way.
  await ask(p.userId, "/sync/today", z.object({ state: z.string() }), {});
  const { activities } = await ask(p.userId, `/activities?date=${addDays(day, -30)}&until=${day}`, activitiesSchema);

  const before = await store.listSkills(p.userId);
  const counts = (a: { type: string }) => before.filter((s) => s.sources.activities.some((id) => isKind(id, a.type)));
  const fresh = [];
  for (const a of activities) {
    const ended = Date.parse(a.started_at) + a.seconds * 1000;
    if (now.getTime() - ended > NEWS_MS || a.seconds < LEAST_SECONDS) continue;
    // A watch notices walks by itself, so they only count for someone who practises walking.
    if (isKind("walking", a.type) && !counts(a).length) continue;
    if (!(await dealtWith(p.userId, "activity", a.id))) fresh.push(a);
  }
  if (!fresh.length) return false;
  await countHours(p.userId, { asService: true });
  const after = await store.listSkills(p.userId);
  const [main, ...rest] = fresh.sort((a, b) => b.seconds - a.seconds);
  const skills = counts(main).flatMap((s) => {
    const current = after.find((x) => x.id === s.id);
    return current ? [{ name: s.name, ...progress(current.minutes), levelBefore: levelAt(s.minutes) }] : [];
  });
  const message = note(activityMessage(main, activities, skills), "activity", 6);
  const said = await sayOnce({ userId: p.userId, kind: "activity", key: main.id, day }, message, send);
  for (const a of rest) await sayOnce({ userId: p.userId, kind: "activity", key: a.id, day }, null, send);
  return said;
}

async function week(p: Person, day: string, now: Date, ask: Ask, send: Send): Promise<boolean> {
  if (!p.weekMessage || !isSunday(day) || lateBy(p.timezone, SUNDAY_AT, now) === null) return false;
  if (await dealtWith(p.userId, "week", day)) return false;
  await countHours(p.userId, { asService: true });
  const start = addDays(day, -6);
  const [skills, practice, minutes, levels, stats, statsBefore, body] = await Promise.all([
    store.listSkills(p.userId),
    store.practiceSince(p.userId, start),
    store.minutesBetween(p.userId, start, day),
    store.levelsBetween(p.userId, start, day),
    store.snapshotAt(p.userId, day),
    store.snapshotAt(p.userId, addDays(day, -7)),
    vitalsConfigured()
      ? ask(p.userId, `/activities?date=${addDays(day, -13)}&until=${day}`, activitiesSchema).catch(orNothing(p.userId, "reading the week's activities"))
      : null,
  ]);
  const [total, totalBefore] = await Promise.all([
    store.practiceTotal(p.userId, start, day, skills),
    store.practiceTotal(p.userId, addDays(start, -7), addDays(day, -7), skills),
  ]);
  const trained = body?.activities.filter((a) => !isKind("walking", a.type));
  const stat = (label: string, id: keyof store.StatValues) => ({ label, now: stats?.[id] ?? null, before: statsBefore?.[id] ?? null });
  const message = weekMessage({
    minutes: total,
    before: totalBefore,
    stats: [stat("Strength", "strength"), stat("Stamina", "stamina"), stat("Knowledge", "knowledge")],
    activities: trained ? [trained.filter((a) => a.date >= start).length, trained.filter((a) => a.date < start).length] : null,
    levels,
    next: nextWeek(weekSkills(skills, minutes, practice, day)),
  });
  return sayOnce({ userId: p.userId, kind: "week", key: day, day }, message && note(message, "week", 12), send);
}

/** Everyone's messages that are due. One person's failure doesn't stop the rest. */
export async function sendMessages(now = new Date(), { ask = vitalsAsService, send }: { ask?: Ask; send?: Send } = {}): Promise<{ sent: number }> {
  const people = await db
    .select({
      userId: homeSettings.userId,
      morningMinutes: homeSettings.morningMinutes,
      trainingResult: homeSettings.trainingResult,
      weekMessage: homeSettings.weekMessage,
      timezone: profiles.timezone,
    })
    .from(homeSettings)
    .innerJoin(profiles, eq(profiles.id, homeSettings.userId))
    .where(
      and(
        isNull(profiles.sampleOf),
        or(isNotNull(homeSettings.morningMinutes), homeSettings.trainingResult, homeSettings.weekMessage),
        // Without a device there is nobody to tell, and no reason to wake Body's server.
        sql`exists (select 1 from ${pushSubscriptions} where ${pushSubscriptions.userId} = ${homeSettings.userId})`,
      ),
    );
  let sent = 0;
  for (const p of people) {
    const day = dayIn(p.timezone, now);
    for (const [what, turn] of [["the morning", morning], ["after training", afterTraining], ["the week", week]] as const) {
      try {
        if (await turn(p, day, now, ask, send)) sent += 1;
      } catch (err) {
        report(`Messages: ${what}`, err, { userId: p.userId });
      }
    }
  }
  return { sent };
}
