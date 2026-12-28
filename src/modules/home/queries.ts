import "server-only";
import { addDays, daysBetween } from "@/lib/days";
import { report } from "@/lib/problems/report";
import { getDisplayName } from "@/lib/profile/store";
import type { HomeSectionId } from "@/lib/preferences/schema";
import { getTimezone, todayFor } from "@/lib/profile/timezone";
import { vitals, vitalsConfigured, vitalsWasLate } from "@/lib/vitals/client";
import { activitiesSchema, activityLogSchema, bodyDaysSchema, garminStatusSchema, statsSchema, todaySchema, trainingPlanSchema, workoutsSchema } from "@/lib/vitals/types";
import { followsFeeds, getBriefForHome, getDueCards, getKnowledge, getLastRead, getMindWeek, getOpenTasks, getReadingDays, getStudyTime, listTags } from "@/modules/mind";
import { loadDailyMoney, spentByDay } from "@/modules/money";
import { progress } from "@/modules/home/lib/levels";
import { daysToGo, PACE_DAYS } from "@/modules/home/lib/pace";
import { nextWeek } from "@/modules/home/lib/messages";
import { weekSkills } from "@/modules/home/lib/send";
import { suggest } from "@/modules/home/lib/suggest";
import { countHours, statValues, withBodySettings, without } from "@/modules/home/lib/sync";
import { fillReading, fillSpending, findTogether } from "@/modules/home/lib/together";
import * as store from "@/modules/home/store";

/** How far back the outline of the double looks. */
export const OUTLINE_DAYS = 90;

/** Home opens with what's known: Body's server may be asleep. The page asks again when it's awake. */
const patient = false;

/** Body's side of Home. Null when Vitals can't be reached; Home still opens. */
async function loadBody(userId: string, then: string) {
  if (!vitalsConfigured()) return null;
  try {
    const { settings, answers } = await withBodySettings(userId, patient, () =>
      Promise.all([
        vitals("/garmin/status", { schema: garminStatusSchema, patient }),
        vitals("/stats", { schema: statsSchema, patient }),
        // Home does without any of these four.
        vitals(`/stats?date=${then}`, { schema: statsSchema, patient }).catch(without(userId, "reading the stats of 90 days ago")),
        vitals("/today", { schema: todaySchema, patient }).catch(without(userId, "reading readiness")),
        vitals("/gym/workouts?limit=1", { schema: workoutsSchema, patient }).catch(without(userId, "reading the last gym session")),
        vitals("/training-plan", { schema: trainingPlanSchema, patient }).catch(without(userId, "reading the training plan")),
      ]),
    );
    const [garmin, stats, before, day, gym, plan] = answers;
    return {
      garmin,
      stats,
      settings,
      // A server that doesn't know the question answers for today.
      before: before?.as_of === then ? before : null,
      readiness: day?.score && day.date ? { ...day.score, date: day.date } : null,
      lastGym: gym?.workouts[0]?.date ?? null,
      planned: plan?.workouts.find((w) => w.date === plan.today && !w.rest && !w.activity_id) ?? null,
    };
  } catch (err) {
    return without(userId, "reading Strength and Stamina")(err);
  }
}

/** Counting may fail without taking the screen down; the last numbers are shown. */
const count = (userId: string, patient = true) =>
  countHours(userId, { patient }).catch((err) => void report("Home: counting hours", err, { userId }));

/**
 * What the added cards show, and only for those that are on Home. Undefined
 * says it wasn't asked for, null that it couldn't be read.
 */
async function loadExtras(userId: string, shown: readonly HomeSectionId[]) {
  const wanted = <T>(id: HomeSectionId, what: string, read: () => Promise<T>) =>
    shown.includes(id) ? read().catch(without(userId, `reading ${what}`)) : undefined;
  const [brief, reading, tasks, activities] = await Promise.all([
    // Wrapped, so that "none yet" isn't taken for "couldn't be read".
    wanted("brief", "the Daily Brief", async () => ({ latest: await getBriefForHome(userId, await getTimezone(userId)) })),
    wanted("reading", "what was read last", () => getLastRead(userId)),
    wanted("tasks", "tasks", () => getOpenTasks(userId)),
    vitalsConfigured()
      ? wanted("activities", "the latest activities", async () => (await vitals("/activities/log?limit=3", { schema: activityLogSchema, patient })).activities.slice(0, 3))
      : null,
  ]);
  return { brief, reading, tasks, activities };
}

export async function loadHome(userId: string, shown: readonly HomeSectionId[]) {
  const today = await todayFor(userId);
  const then = addDays(today, -OUTLINE_DAYS);
  const [name, body, knowledge, snapshot, settings, cards, money, hasFeeds, extras] = await Promise.all([
    getDisplayName(userId),
    loadBody(userId, then),
    getKnowledge(userId),
    store.snapshotAt(userId, then),
    store.getSettings(userId),
    getDueCards(userId),
    loadDailyMoney(userId, today).catch(without(userId, "reading Money")),
    followsFeeds(userId),
    loadExtras(userId, shown),
    count(userId, patient),
  ]);
  const [skills, practice, levelUps, confirmed] = await Promise.all([
    store.listSkills(userId),
    store.practiceSince(userId, addDays(today, 1 - PACE_DAYS)),
    store.unseenLevels(userId),
    store.isConfirmed(userId, today),
  ]);

  // Vitals can work out any day from the readings it holds. Knowledge is only
  // known from the day snapshots began.
  const past = statValues(body?.before ?? null, null);
  const before: store.StatValues = {
    strength: past.strength ?? snapshot?.strength ?? null,
    stamina: past.stamina ?? snapshot?.stamina ?? null,
    knowledge: snapshot?.knowledge ?? null,
  };
  const paced = skills.map((s) => {
    const { level, fraction, left } = progress(s.minutes);
    const done = practice.get(s.id);
    return {
      id: s.id,
      name: s.name,
      level,
      fraction,
      left,
      days: done && left ? daysToGo(left, done.minutes, done.first, today) : null,
      idleDays: done ? daysBetween(done.last, today) : null,
    };
  });
  const { readiness, lastGym, planned } = body ?? { readiness: null, lastGym: null, planned: null };
  const suggestions = suggest({
    readiness: readiness?.trusted && readiness.date === today ? readiness.value : null,
    daysSinceGym: lastGym ? daysBetween(lastGym, today) : null,
    planned: planned && { name: planned.name ?? "a workout", size: planned.distance ?? planned.duration },
    cards,
    toSort: money?.toSort ?? 0,
    hasFeeds,
    skills: paced,
  });
  return {
    today,
    then,
    name,
    body,
    bodyOff: !vitalsConfigured(),
    /** Something of Body's is missing or from earlier, because its server was asleep. */
    bodyLate: vitalsWasLate(),
    knowledge,
    before,
    settings,
    cards,
    money,
    skills: paced,
    suggestions,
    levelUps,
    confirmed,
    hasFeeds,
    extras,
  };
}

export async function loadCheckin(userId: string, day: string | null) {
  const today = await todayFor(userId);
  const valid = day && day <= today && day >= addDays(today, -store.EDITABLE_DAYS) ? day : today;
  await count(userId);
  const [{ rows, confirmed }, settings] = await Promise.all([store.getDay(userId, valid), store.getSettings(userId)]);
  return { today, day: valid, rows, confirmed, reminder: settings.reminderMinutes };
}

const WEEKS = 12;
const weekday = (day: string) => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;

export async function loadSkill(userId: string, id: string) {
  const [skills, tags, today] = await Promise.all([store.listSkills(userId), listTags(userId), todayFor(userId)]);
  const skill = skills.find((s) => s.id === id);
  if (!skill) return null;
  const first = addDays(today, -weekday(today) - (WEEKS - 1) * 7);
  const [days, levels] = await Promise.all([store.skillDays(userId, id, first), store.skillLevels(userId, id)]);
  const weeks = Array.from({ length: WEEKS }, (_, i) => {
    const start = addDays(first, i * 7);
    const end = addDays(start, 6);
    return { start, minutes: days.filter((d) => d.day >= start && d.day <= end).reduce((a, d) => a + d.minutes, 0) };
  });
  return { skill, tags, weeks, levels };
}

export const loadSkillForm = async (userId: string) => ({ tags: await listTags(userId), body: vitalsConfigured() });

/** The seven days ending on the last Sunday (today, on a Sunday). */
export const weekEnd = (today: string) => addDays(today, -((weekday(today) + 1) % 7));

/** How far back days are compared with each other. */
const TOGETHER_DAYS = 180;

/** Sleep, training, spending and reading, set against each other. Amounts stay in here. */
async function loadTogether(userId: string, today: string) {
  const [from, to] = [addDays(today, -TOGETHER_DAYS), addDays(today, -1)];
  const [body, spent, read] = await Promise.all([
    vitalsConfigured()
      ? vitals(`/days?days=${TOGETHER_DAYS}`, { schema: bodyDaysSchema }).catch(without(userId, "reading sleep and training by day"))
      : null,
    spentByDay(userId, from, to).catch(without(userId, "reading spending by day")),
    getReadingDays(userId, from, to),
  ]);
  const series = (pick: "asleep_s" | "trained_s") =>
    new Map((body?.days ?? []).flatMap((d) => (d[pick] === null ? [] : [[d.date, d[pick]] as const])));
  return findTogether({
    asleep: series("asleep_s"),
    trained: series("trained_s"),
    spent: fillSpending(spent ?? new Map()),
    read: fillReading(read, to),
  });
}

export async function loadWeek(userId: string) {
  const [today, timezone] = await Promise.all([todayFor(userId), getTimezone(userId)]);
  const end = weekEnd(today);
  const start = addDays(end, -6);
  await count(userId);
  const [skills, practice, now, before, levels, mind, stats, statsBefore, together, trained, studied] = await Promise.all([
    store.listSkills(userId),
    store.practiceSince(userId, start),
    store.minutesBetween(userId, start, end),
    store.minutesBetween(userId, addDays(start, -7), addDays(end, -7)),
    store.levelsBetween(userId, start, end),
    getMindWeek(userId, end, timezone),
    store.snapshotAt(userId, end),
    store.snapshotAt(userId, addDays(end, -7)),
    loadTogether(userId, today),
    vitalsConfigured()
      ? vitals(`/activities?date=${start}&until=${end}`, { schema: activitiesSchema }).catch(without(userId, "reading the week's training"))
      : null,
    getStudyTime(userId, { from: start, to: end, timezone }),
  ]);
  const minutes = (all: { seconds: number }[] | undefined) => Math.round((all ?? []).reduce((sum, x) => sum + x.seconds, 0) / 60);
  const byHand = skills.filter((s) => !s.sources.activities.length && !s.sources.tagIds.length);
  return {
    start,
    end,
    // Only what is timed: nobody counts the minutes in Money or Ask.
    time: {
      body: minutes(trained?.activities),
      mind: minutes(studied),
      other: byHand.reduce((sum, s) => sum + (now.get(s.id) ?? 0), 0),
    },
    skills: skills
      .map((s) => ({ id: s.id, name: s.name, minutes: now.get(s.id) ?? 0, before: before.get(s.id) ?? 0 }))
      .sort((a, b) => b.minutes - a.minutes),
    levels,
    mind,
    stats: stats ?? statValues(null, null),
    statsBefore,
    together,
    next: nextWeek(weekSkills(skills, now, practice, today)),
  };
}
