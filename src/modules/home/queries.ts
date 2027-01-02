import "server-only";
import { addDays, daysBetween, hourIn } from "@/lib/days";
import { report } from "@/lib/problems/report";
import { getDisplayName } from "@/lib/profile/store";
import type { HomeSectionId } from "@/lib/preferences/schema";
import { getTimezone, todayFor } from "@/lib/profile/timezone";
import { vitals, vitalsConfigured, vitalsWasLate } from "@/lib/vitals/client";
import { activitiesSchema, activityLogSchema, bodyDaysSchema, bodyYearSchema, garminStatusSchema, todaySchema, trainingPlanSchema, type World, workoutsSchema, worldSchema, worldWeeksSchema } from "@/lib/vitals/types";
import { plannedOn, planIsWaiting } from "@/modules/body";
import { followsFeeds, getBriefForHome, getDueCards, getKeptOn, getLastRead, getMindBetween, getMindWeek, getOpenTasks, getReadingDays, getStudyTime, listTags } from "@/modules/mind";
import { getSettings as getMoneySettings, listCategories, listTransactions, loadDailyMoney, loadHomeInvestments, loadMoneyYear, spentByDay } from "@/modules/money";
import { duration } from "@/modules/home/format";
import { progress } from "@/modules/home/lib/levels";
import { daysToGo, PACE_DAYS } from "@/modules/home/lib/pace";
import { nextWeek } from "@/modules/home/lib/messages";
import { weekSkills } from "@/modules/home/lib/send";
import { suggest } from "@/modules/home/lib/suggest";
import { countHours, withBodySettings, without } from "@/modules/home/lib/sync";
import { fillReading, fillSpending, findTogether } from "@/modules/home/lib/together";
import { compare } from "@/modules/home/lib/world/compare";
import { personOn, studyOn, valuesOf } from "@/modules/home/lib/world/standing";
import { noteFor } from "@/modules/home/lib/world/words";
import * as store from "@/modules/home/store";

/** How far back the outline of the double looks. */
export const OUTLINE_DAYS = 90;

/** From this hour on, where the person is. */
const EVENING = 18;

/** Home opens with what's known: Body's server may be asleep. The page asks again when it's awake. */
const patient = false;

/** Body's side of Home. Null when Vitals can't be reached; Home still opens. */
async function loadBody(userId: string, today: string) {
  if (!vitalsConfigured()) return null;
  try {
    const { settings, answers } = await withBodySettings(userId, patient, () =>
      Promise.all([
        vitals("/garmin/status", { schema: garminStatusSchema, patient }),
        // Home does without any of these three.
        vitals("/today", { schema: todaySchema, patient }).catch(without(userId, "reading readiness")),
        vitals("/gym/workouts?limit=1", { schema: workoutsSchema, patient }).catch(without(userId, "reading the last gym session")),
        vitals("/training-plan", { schema: trainingPlanSchema, patient }).catch(without(userId, "reading the training plan")),
      ]),
    );
    const [garmin, day, gym, plan] = answers;
    return {
      garmin,
      settings,
      readiness: day?.score && day.date ? { ...day.score, date: day.date } : null,
      lastGym: gym?.workouts[0]?.date ?? null,
      planned: await plannedOn(userId, today, plan?.today === today ? plan.workouts : [], async () => {
        if (gym?.workouts[0]?.date === today) return ["strength_training"];
        return (await vitals(`/activities?date=${today}`, { schema: activitiesSchema, patient })).activities.map((a) => a.type);
      }).catch(without(userId, "reading today's plan")),
      waiting: await planIsWaiting(userId, today).catch(() => false),
    };
  } catch (err) {
    return without(userId, "reading what Body has for Home")(err);
  }
}

/** Body's figures on a day, for comparing. Null when they can't be read. */
async function figuresOn(userId: string, day: string | null): Promise<World | null> {
  if (!vitalsConfigured()) return null;
  const world = await vitals(day ? `/world?date=${day}` : "/world", { schema: worldSchema, patient }).catch(
    without(userId, `reading the figures for Strength and Stamina${day ? ` on ${day}` : ""}`),
  );
  // A server that doesn't know the question answers for today.
  return day && world?.today !== day ? null : world;
}

type Settings = Pick<store.Settings, "birthYear" | "sex" | "rankSeen">;

/** The numbers on an earlier day: Body's worked out again from its figures, and what was noted down that night for the rest. */
async function valuesOn(userId: string, settings: Settings, day: string): Promise<store.StatValues> {
  const person = personOn(settings, day);
  const [body, noted] = await Promise.all([person && figuresOn(userId, day), store.snapshotAt(userId, day)]);
  const again = person && body ? valuesOf(compare(person, body, null).parts) : null;
  return {
    strength: again?.strength ?? noted?.strength ?? null,
    stamina: again?.stamina ?? noted?.stamina ?? null,
    knowledge: noted?.knowledge ?? null,
  };
}

/** Where someone stands among adults like them, and their points out of 100. Null until it's known who those are. */
async function rankAmong(settings: Settings, userId: string, today: string, timezone: string) {
  const person = personOn(settings, today);
  if (!person) return null;
  const [body, study] = await Promise.all([figuresOn(userId, null), studyOn(userId, today, timezone).catch(without(userId, "reading study habits"))]);
  return { person, birthYear: settings.birthYear!, body, seen: settings.rankSeen, ...compare(person, body, study) };
}
export type WorldRank = NonNullable<Awaited<ReturnType<typeof rankAmong>>>;

export async function loadRank(userId: string) {
  const [settings, today, timezone] = await Promise.all([store.getSettings(userId), todayFor(userId), getTimezone(userId)]);
  return { rank: await rankAmong(settings, userId, today, timezone), bodyOff: !vitalsConfigured(), bodyLate: vitalsWasLate() };
}

export type StatId = keyof store.StatValues;
const PART_OF = { strength: "strength", stamina: "stamina", knowledge: "mind" } as const;

/** A number out of 100 with where it stands, or what it waits for. */
export type StatNow = { id: StatId; value: number | null; share: number | null; note: string };

function statsNow(rank: WorldRank | null, late: boolean): StatNow[] {
  return (["strength", "stamina", "knowledge"] as const).map((id) => {
    const part = rank?.parts.find((p) => p.id === PART_OF[id]);
    return { id, value: part?.points ?? null, share: part?.share ?? null, note: noteFor(PART_OF[id], { asked: rank !== null, body: rank?.body ?? null, off: !vitalsConfigured(), late }) };
  });
}

/** Strength and Stamina, for Body's first screen. */
export async function loadBodyStats(userId: string): Promise<StatNow[]> {
  const { rank, bodyLate } = await loadRank(userId);
  return statsNow(rank, bodyLate).filter((s) => s.id !== "knowledge");
}

const HISTORY_WEEKS = 12;

/** One stat with every figure behind it, and how it got there. */
export async function loadStat(userId: string, id: StatId) {
  const [settings, today, timezone] = await Promise.all([store.getSettings(userId), todayFor(userId), getTimezone(userId)]);
  const person = personOn(settings, today);
  const past = async () => {
    if (!person) return [];
    if (id === "knowledge") return store.knowledgeSince(userId, addDays(today, -7 * (HISTORY_WEEKS - 1)));
    if (!vitalsConfigured()) return [];
    const held = await vitals("/world/weeks", { schema: worldWeeksSchema, patient }).catch(without(userId, `reading ${id} over the last weeks`));
    return (held?.weeks ?? []).flatMap((w) => {
      const value = valuesOf(compare(personOn(settings, w.today)!, w, null).parts)[id];
      return value === null ? [] : [{ date: w.today, value }];
    });
  };
  const [rank, history] = await Promise.all([rankAmong(settings, userId, today, timezone), past()]);
  const late = vitalsWasLate();
  const now = statsNow(rank, late).find((s) => s.id === id)!;
  const weekAgo = addDays(today, -7);
  return {
    ...now,
    part: rank?.parts.find((p) => p.id === PART_OF[id]) ?? null,
    body: rank?.body ?? null,
    known: person ? { birthYear: settings.birthYear!, sex: person.sex } : null,
    history,
    /** A week ago, or the last night before that. */
    previous: history.findLast((h) => h.date <= weekAgo && h.date > addDays(weekAgo, -7))?.value ?? null,
    late,
  };
}
export type StatPage = Awaited<ReturnType<typeof loadStat>>;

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
  const [settings, timezone] = await Promise.all([store.getSettings(userId), getTimezone(userId)]);
  const [name, body, before, cards, money, hasFeeds, extras, rank] = await Promise.all([
    getDisplayName(userId),
    loadBody(userId, today),
    valuesOn(userId, settings, then),
    getDueCards(userId),
    loadDailyMoney(userId, today).catch(without(userId, "reading Money")),
    followsFeeds(userId),
    loadExtras(userId, shown, today),
    rankAmong(settings, userId, today, timezone),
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
    stats: statsNow(rank, vitalsWasLate()),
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
  const [settings] = await Promise.all([store.getSettings(userId), count(userId)]);
  const [skills, practice, now, before, levels, mind, stats, statsBefore, together, trained, studied] = await Promise.all([
    store.listSkills(userId),
    store.practiceSince(userId, start),
    store.minutesBetween(userId, start, end),
    store.minutesBetween(userId, addDays(start, -7), addDays(end, -7)),
    store.levelsBetween(userId, start, end),
    getMindWeek(userId, end, timezone),
    valuesOn(userId, settings, end),
    valuesOn(userId, settings, addDays(end, -7)),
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
    stats,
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
  const settings = await store.getSettings(userId);
  const [skills, practised, levels, mind, first, then, now, body, money, knowledge] = await Promise.all([
    store.listSkills(userId),
    store.minutesBetween(userId, start, end),
    store.levelsBetween(userId, start, end),
    getMindBetween(userId, start, end, timezone),
    store.firstSnapshot(userId, start, end),
    valuesOn(userId, settings, start),
    valuesOn(userId, settings, end),
    vitalsConfigured() ? vitals(`/year?year=${year}`, { schema: bodyYearSchema }).catch(without(userId, "adding up the year's training")) : null,
    loadMoneyYear(userId, year, today).catch(without(userId, "adding up the year's money")),
    // As Home says it: a snapshot is from last night.
    year === thisYear && settings.birthYear && settings.sex
      ? studyOn(userId, today, timezone).then((study) => valuesOf(compare(personOn(settings, today)!, null, study).parts).knowledge)
      : null,
  ]);
  return {
    year,
    start,
    end,
    over: end !== today,
    body,
    mind,
    money,
    showAmounts: settings.showAmounts,
    now: { ...now, knowledge: knowledge ?? now.knowledge },
    then: { ...then, knowledge: first?.knowledge ?? null },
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
