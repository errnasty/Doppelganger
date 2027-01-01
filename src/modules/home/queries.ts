import "server-only";
import { addDays, daysBetween, hourIn } from "@/lib/days";
import { report } from "@/lib/problems/report";
import { getDisplayName } from "@/lib/profile/store";
import type { HomeSectionId } from "@/lib/preferences/schema";
import { getTimezone, todayFor } from "@/lib/profile/timezone";
import { vitals, vitalsConfigured, vitalsWasLate } from "@/lib/vitals/client";
import { activitiesSchema, activityLogSchema, bodyDaysSchema, bodyYearSchema, garminStatusSchema, statsSchema, todaySchema, trainingPlanSchema, workoutsSchema, worldSchema } from "@/lib/vitals/types";
import { plannedOn, planIsWaiting } from "@/modules/body";
import { followsFeeds, getBriefForHome, getDueCards, getKeptOn, getLastRead, getMindBetween, getMindWeek, getOpenTasks, getReadingDays, getStudyHabit, getStudyTime, listTags } from "@/modules/mind";
import { getSettings as getMoneySettings, listCategories, listTransactions, loadDailyMoney, loadHomeInvestments, loadMoneyYear, spentByDay } from "@/modules/money";
import { duration } from "@/modules/home/format";
import { knowledgeOf } from "@/modules/home/lib/knowledge";
import { progress } from "@/modules/home/lib/levels";
import { daysToGo, PACE_DAYS } from "@/modules/home/lib/pace";
import { nextWeek } from "@/modules/home/lib/messages";
import { weekSkills } from "@/modules/home/lib/send";
import { suggest } from "@/modules/home/lib/suggest";
import { countHours, statValues, withBodySettings, without } from "@/modules/home/lib/sync";
import { fillReading, fillSpending, findTogether } from "@/modules/home/lib/together";
import { compare } from "@/modules/home/lib/world/compare";
import { ageIn } from "@/modules/home/lib/world/person";
import * as store from "@/modules/home/store";

/** How far back the outline of the double looks. */
export const OUTLINE_DAYS = 90;

/** From this hour on, where the person is. */
const EVENING = 18;

/** Home opens with what's known: Body's server may be asleep. The page asks again when it's awake. */
const patient = false;

/** Body's side of Home. Null when Vitals can't be reached; Home still opens. */
async function loadBody(userId: string, then: string, today: string) {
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
      planned: await plannedOn(userId, today, plan?.today === today ? plan.workouts : [], async () => {
        if (gym?.workouts[0]?.date === today) return ["strength_training"];
        return (await vitals(`/activities?date=${today}`, { schema: activitiesSchema, patient })).activities.map((a) => a.type);
      }).catch(without(userId, "reading today's plan")),
      waiting: await planIsWaiting(userId, today).catch(() => false),
    };
  } catch (err) {
    return without(userId, "reading Strength and Stamina")(err);
  }
}

/** How far back reading and studying count towards the world rank. */
const HABIT_DAYS = 28;

/** Where someone stands among adults like them. Null until it's known who those are. */
async function rankAmong({ birthYear, sex, rankSeen }: Pick<store.Settings, "birthYear" | "sex" | "rankSeen">, userId: string, today: string, timezone: string) {
  if (!birthYear || !sex) return null;
  const [body, study] = await Promise.all([
    vitalsConfigured() ? vitals("/world", { schema: worldSchema, patient }).catch(without(userId, "reading the figures for the world rank")) : null,
    store
      .studyByDay(userId)
      .then((logged) => getStudyHabit(userId, { from: addDays(today, 1 - HABIT_DAYS), to: today, timezone, logged }))
      .catch(without(userId, "reading study habits")),
  ]);
  const person = { age: ageIn(birthYear, today), sex };
  return { person, birthYear, body, seen: rankSeen, ...compare(person, body, study) };
}
export type WorldRank = NonNullable<Awaited<ReturnType<typeof rankAmong>>>;

export async function loadRank(userId: string) {
  const [settings, today, timezone] = await Promise.all([store.getSettings(userId), todayFor(userId), getTimezone(userId)]);
  return { rank: await rankAmong(settings, userId, today, timezone), bodyOff: !vitalsConfigured(), bodyLate: vitalsWasLate() };
}

/** Counting may fail without taking the screen down; the last numbers are shown. */
const count = (userId: string, patient = true) =>
  countHours(userId, { patient }).catch((err) => void report("Home: counting hours", err, { userId }));

const INVESTMENTS: readonly HomeSectionId[] = ["return", "movers", "allocation"];

/**
 * What the added cards show, and only for those that are on Home. Undefined
 * says it wasn't asked for, null that it couldn't be read.
 */
async function loadExtras(userId: string, shown: readonly HomeSectionId[], today: string) {
  const wanted = <T>(id: HomeSectionId, what: string, read: () => Promise<T>) =>
    shown.includes(id) ? read().catch(without(userId, `reading ${what}`)) : undefined;
  const [brief, reading, tasks, investments, activities] = await Promise.all([
    // Wrapped, so that "none yet" isn't taken for "couldn't be read".
    wanted("brief", "the Daily Brief", async () => ({ latest: await getBriefForHome(userId, await getTimezone(userId)) })),
    wanted("reading", "what was read last", () => getLastRead(userId)),
    wanted("tasks", "tasks", () => getOpenTasks(userId)),
    // One read for all three of its cards.
    INVESTMENTS.some((id) => shown.includes(id)) ? loadHomeInvestments(userId, today).catch(without(userId, "reading investments")) : undefined,
    vitalsConfigured()
      ? wanted("activities", "the latest activities", async () => (await vitals("/activities/log?limit=3", { schema: activityLogSchema, patient })).activities.slice(0, 3))
      : null,
  ]);
  return { brief, reading, tasks, investments, activities };
}

export async function loadHome(userId: string, shown: readonly HomeSectionId[]) {
  const today = await todayFor(userId);
  const then = addDays(today, -OUTLINE_DAYS);
  const [name, timezone, body, knowledge, snapshot, settings, cards, money, hasFeeds, extras, rank] = await Promise.all([
    getDisplayName(userId),
    getTimezone(userId),
    loadBody(userId, then, today),
    knowledgeOf(userId),
    store.snapshotAt(userId, then),
    store.getSettings(userId),
    getDueCards(userId),
    loadDailyMoney(userId, today).catch(without(userId, "reading Money")),
    followsFeeds(userId),
    loadExtras(userId, shown, today),
    Promise.all([store.getSettings(userId), getTimezone(userId)]).then(([mine, zone]) => rankAmong(mine, userId, today, zone)),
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
      // One day says nothing yet about a pace.
      days: done && left && done.first !== done.last ? daysToGo(left, done.minutes, done.first, today) : null,
      idleDays: done ? daysBetween(done.last, today) : null,
    };
  });
  const { readiness, lastGym, planned, waiting } = body ?? { readiness: null, lastGym: null, planned: null, waiting: false };
  const suggestions = suggest({
    readiness: readiness?.trusted && readiness.date === today ? readiness.value : null,
    daysSinceGym: lastGym ? daysBetween(lastGym, today) : null,
    planned,
    waiting,
    cards,
    toSort: money?.toSort ?? 0,
    hasFeeds,
    skills: paced,
  });
  return {
    today,
    then,
    /** The day is mostly done: Home leads with what's left of it. */
    evening: hourIn(timezone) >= EVENING,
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
    rank,
  };
}

export async function loadCheckin(userId: string, day: string | null) {
  const today = await todayFor(userId);
  const valid = day && day <= today && day >= addDays(today, -store.EDITABLE_DAYS) ? day : today;
  await count(userId);
  const [{ rows, confirmed }, settings] = await Promise.all([store.getDay(userId, valid), store.getSettings(userId)]);
  return { today, day: valid, rows, confirmed, reminder: settings.reminderMinutes };
}

/** How far back Body answers for sleep by day. */
const SLEEP_DAYS = 366;

/** Everything one day held. Each part is what its own tab says for that day. */
export async function loadDay(userId: string, asked: string | null) {
  const [today, timezone] = await Promise.all([todayFor(userId), getTimezone(userId)]);
  const day = asked && asked <= today ? asked : today;
  const recent = day >= addDays(today, -store.EDITABLE_DAYS);
  if (recent) await count(userId, patient);
  const lost = without(userId, "reading a day of Body");
  const sleep = async () => {
    if (day === today) {
      const now = await vitals("/today", { schema: todaySchema, patient });
      return now.date === today ? (now.headlines.find((h) => h.key === "sleep")?.value ?? null) : null;
    }
    // Your week asks for the shorter stretch, so that answer is often at hand.
    const back = daysBetween(day, today) <= TOGETHER_DAYS ? TOGETHER_DAYS : SLEEP_DAYS;
    const { days } = await vitals(`/days?days=${back}`, { schema: bodyDaysSchema, patient });
    const seconds = days.find((d) => d.date === day)?.asleep_s;
    return seconds ? duration(Math.round(seconds / 60)) : null;
  };
  const missing = Symbol();
  const [asleep, trained, practised, levels, mind, kept, settings, spent, money, payments, categories] = await Promise.all([
    vitalsConfigured() ? sleep().catch((err) => (lost(err), missing)) : null,
    vitalsConfigured() ? vitals(`/activities?date=${day}&until=${day}`, { schema: activitiesSchema, patient }).catch((err) => (lost(err), missing)) : null,
    store.getDay(userId, day),
    store.levelsBetween(userId, day, day),
    getMindBetween(userId, day, day, timezone),
    getKeptOn(userId, day, timezone),
    store.getSettings(userId),
    spentByDay(userId, day, day),
    getMoneySettings(userId),
    listTransactions(userId, { from: day, to: day }),
    listCategories(userId),
  ]);
  const names = new Map(categories.map((c) => [c.id, c.name]));
  return {
    day,
    today,
    asleep: typeof asleep === "string" ? asleep : null,
    activities: trained && typeof trained === "object" ? trained.activities : [],
    bodyMissing: asleep === missing || trained === missing,
    practice: practised.rows.filter((r) => r.minutes > 0),
    confirmed: practised.confirmed,
    editable: recent,
    levels,
    mind,
    kept,
    spent: {
      total: spent.get(day) ?? 0,
      currency: money.currency,
      payments: payments.transactions.map((t) => ({
        id: t.id,
        name: t.merchant || t.description,
        category: t.categoryId ? (names.get(t.categoryId) ?? null) : "No category yet",
        amount: t.amount,
        currency: t.currency,
      })),
    },
    showAmounts: settings.showAmounts,
  };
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
  const [practised, practisedBefore] = await Promise.all([
    store.practiceTotal(userId, start, end, skills),
    store.practiceTotal(userId, addDays(start, -7), addDays(end, -7), skills),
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
    practice: { total: practised, before: practisedBefore },
    levels,
    mind,
    stats: stats ?? statValues(null, null),
    statsBefore,
    together,
    next: nextWeek(weekSkills(skills, now, practice, today)),
  };
}

/** The year someone would look back on: this one, or the last one while January is new. */
export const yearToReview = (today: string) => Number(today.slice(0, 4)) - (today.slice(5) < "01-16" ? 1 : 0);

export async function loadYear(userId: string, asked: number | null) {
  const [today, timezone] = await Promise.all([todayFor(userId), getTimezone(userId)]);
  const thisYear = Number(today.slice(0, 4));
  const year = asked && asked >= 2000 && asked <= thisYear ? asked : yearToReview(today);
  const start = `${year}-01-01`;
  const end = year === thisYear ? today : `${year}-12-31`;
  const bodyOn = (day: string) => vitals(`/stats?date=${day}`, { schema: statsSchema }).catch(without(userId, `reading the stats of ${day}`));
  const [skills, practised, levels, mind, first, last, was, is, body, money, settings, knowledge] = await Promise.all([
    store.listSkills(userId),
    store.minutesBetween(userId, start, end),
    store.levelsBetween(userId, start, end),
    getMindBetween(userId, start, end, timezone),
    store.firstSnapshot(userId, start, end),
    store.snapshotAt(userId, end),
    vitalsConfigured() ? bodyOn(start) : null,
    vitalsConfigured() ? bodyOn(end) : null,
    vitalsConfigured() ? vitals(`/year?year=${year}`, { schema: bodyYearSchema }).catch(without(userId, "adding up the year's training")) : null,
    loadMoneyYear(userId, year, today).catch(without(userId, "adding up the year's money")),
    store.getSettings(userId),
    // As Home says it: a snapshot is from last night.
    year === thisYear ? knowledgeOf(userId) : null,
  ]);
  const [then, now] = [statValues(was, null), statValues(is, null)];
  return {
    year,
    start,
    end,
    over: end !== today,
    body,
    mind,
    money,
    showAmounts: settings.showAmounts,
    now: { strength: now.strength ?? last?.strength ?? null, stamina: now.stamina ?? last?.stamina ?? null, knowledge: knowledge?.value ?? last?.knowledge ?? null },
    then: { strength: then.strength ?? null, stamina: then.stamina ?? null, knowledge: first?.knowledge ?? null },
    /** Knowledge is only known from the day it was first noted down. */
    since: { strength: start, stamina: start, knowledge: first?.day ?? start },
    skills: skills
      .map((s) => {
        const reached = levels.filter((l) => l.skillId === s.id);
        return { id: s.id, name: s.name, minutes: practised.get(s.id) ?? 0, levels: reached.length, level: Math.max(0, ...reached.map((l) => l.level)) };
      })
      .filter((s) => s.minutes > 0)
      .sort((a, b) => b.minutes - a.minutes),
  };
}
