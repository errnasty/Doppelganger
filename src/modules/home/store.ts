import "server-only";
import { and, asc, desc, eq, gt, gte, inArray, isNotNull, lte, type SQL, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { db } from "@/lib/db";
import { holdOn } from "@/lib/db/hold";
import { addDays, daysBetween } from "@/lib/days";
import {
  homeSettings,
  levelEvents,
  masterySkills,
  pushSubscriptions,
  skillCheckins,
  skillSources,
  statSnapshots,
} from "@/modules/home/db/schema";
import { DAILY_CAP, dayTotal, type Sources } from "@/modules/home/lib/detect";
import { type Feeds, feedsOf } from "@/modules/home/lib/feeds";
import { levelAt } from "@/modules/home/lib/levels";

// Every function takes the owner's ID, which callers read from the session.

/** How many past days can still be changed, besides today. */
export const EDITABLE_DAYS = 7;
export const MAX_SKILLS = 12;

export class HomeError extends Error {}

export type Skill = { id: string; name: string; sources: Sources; minutes: number };
export type Settings = Pick<typeof homeSettings.$inferSelect, "setUpAt" | "setupListHidden" | "reminderMinutes" | "showAmounts" | "morningMinutes" | "trainingResult" | "weekMessage" | "birthYear" | "sex" | "rankSeen">;

// ── settings ────────────────────────────────────────────────────────────────

export async function getSettings(userId: string): Promise<Settings> {
  const [row] = await db.select().from(homeSettings).where(eq(homeSettings.userId, userId)).limit(1);
  return row ?? { setUpAt: null, setupListHidden: false, reminderMinutes: null, showAmounts: false, morningMinutes: null, trainingResult: false, weekMessage: false, birthYear: null, sex: null, rankSeen: null };
}

export async function saveSettings(userId: string, change: Partial<Settings>) {
  await db
    .insert(homeSettings)
    .values({ userId, ...change })
    .onConflictDoUpdate({ target: homeSettings.userId, set: change });
}

/** Remembers the highest rank and step shown, and never a lower one. */
export async function seeRank(userId: string, place: number) {
  await db
    .update(homeSettings)
    .set({ rankSeen: sql`greatest(${homeSettings.rankSeen}, ${place}::smallint)` })
    .where(eq(homeSettings.userId, userId));
}

export async function addDevice(userId: string, device: { endpoint: string; p256dh: string; auth: string }) {
  // A shared browser belongs to whoever turned reminders on last.
  await db
    .insert(pushSubscriptions)
    .values({ userId, ...device })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: { userId, p256dh: device.p256dh, auth: device.auth },
    });
}

/** Whether any phone or computer of theirs takes messages. */
export async function hasDevice(userId: string): Promise<boolean> {
  const [any] = await db.select({ id: pushSubscriptions.endpoint }).from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId)).limit(1);
  return Boolean(any);
}

// ── skills ──────────────────────────────────────────────────────────────────

export async function listSkills(userId: string): Promise<Skill[]> {
  const [skills, sources, totals] = await Promise.all([
    db
      .select({ id: masterySkills.id, name: masterySkills.name })
      .from(masterySkills)
      .where(and(eq(masterySkills.userId, userId), eq(masterySkills.archived, false)))
      .orderBy(asc(masterySkills.createdAt), asc(masterySkills.name)),
    db.select().from(skillSources).where(eq(skillSources.userId, userId)),
    db
      .select({ skillId: skillCheckins.skillId, minutes: sql<number>`sum(${skillCheckins.minutes})::int` })
      .from(skillCheckins)
      .where(eq(skillCheckins.userId, userId))
      .groupBy(skillCheckins.skillId),
  ]);
  return skills.map((s) => {
    const mine = sources.filter((x) => x.skillId === s.id);
    return {
      ...s,
      minutes: totals.find((t) => t.skillId === s.id)?.minutes ?? 0,
      sources: {
        activities: mine.flatMap((x) => x.activity ?? []),
        tagIds: mine.flatMap((x) => x.tagId ?? []),
      },
    };
  });
}

/** Adds or changes a skill. `ownTags` are the person's own tag IDs, from Mind. */
export async function saveSkill(
  userId: string,
  id: string | null,
  { name, sources }: { name: string; sources: Sources },
  ownTags: string[],
): Promise<string> {
  if (sources.tagIds.some((t) => !ownTags.includes(t))) throw new HomeError("That tag no longer exists.");
  return db.transaction(async (tx) => {
    // One change at a time per person, so the limit and the name check hold.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`skills:${userId}`}))`);
    const all = await tx.select().from(masterySkills).where(eq(masterySkills.userId, userId));
    const same = all.find((s) => s.name.toLowerCase() === name.toLowerCase() && s.id !== id);
    if (same && (id || !same.archived)) {
      throw new HomeError(same.archived ? `You stopped tracking a skill called ${name}. Pick another name, or resume it from Add a skill.` : `You already track ${name}.`);
    }
    let skillId = id ?? same?.id;
    if (!id && all.filter((s) => !s.archived).length >= MAX_SKILLS) {
      throw new HomeError(`${MAX_SKILLS} skills is the most you can track at once.`);
    }
    if (skillId) {
      const [row] = await tx
        .update(masterySkills)
        .set({ name, archived: false })
        .where(and(eq(masterySkills.id, skillId), eq(masterySkills.userId, userId)))
        .returning({ id: masterySkills.id });
      if (!row) throw new HomeError("That skill no longer exists.");
    } else {
      [{ id: skillId }] = await tx.insert(masterySkills).values({ userId, name }).returning({ id: masterySkills.id });
    }
    await tx.delete(skillSources).where(and(eq(skillSources.skillId, skillId), eq(skillSources.userId, userId)));
    const rows = [
      ...new Set(sources.activities),
    ].map((activity) => ({ userId, skillId, activity, tagId: null as string | null }));
    const tagRows = [...new Set(sources.tagIds)].map((tagId) => ({ userId, skillId, activity: null, tagId }));
    if (rows.length + tagRows.length) await tx.insert(skillSources).values([...rows, ...tagRows]);
    return skillId;
  });
}

/** Stops tracking a skill. Its hours are kept. */
export async function archiveSkill(userId: string, id: string) {
  await db
    .update(masterySkills)
    .set({ archived: true })
    .where(and(eq(masterySkills.id, id), eq(masterySkills.userId, userId)));
}

/** Skills they stopped tracking, with the hours kept for each. */
export function listStopped(userId: string): Promise<{ id: string; name: string; minutes: number }[]> {
  return db
    .select({ id: masterySkills.id, name: masterySkills.name, minutes: sql<number>`coalesce(sum(${skillCheckins.minutes}), 0)::int` })
    .from(masterySkills)
    .leftJoin(skillCheckins, eq(skillCheckins.skillId, masterySkills.id))
    .where(and(eq(masterySkills.userId, userId), eq(masterySkills.archived, true)))
    .groupBy(masterySkills.id)
    .orderBy(asc(masterySkills.name));
}

/** Tracks a stopped skill again, as it was. */
export async function resumeSkill(userId: string, id: string) {
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`skills:${userId}`}))`);
    const all = await tx.select().from(masterySkills).where(eq(masterySkills.userId, userId));
    if (!all.some((s) => s.id === id)) throw new HomeError("That skill no longer exists.");
    if (all.filter((s) => !s.archived && s.id !== id).length >= MAX_SKILLS) {
      throw new HomeError(`${MAX_SKILLS} skills is the most you can track at once.`);
    }
    await tx.update(masterySkills).set({ archived: false }).where(and(eq(masterySkills.id, id), eq(masterySkills.userId, userId)));
  });
}

// ── hours ───────────────────────────────────────────────────────────────────

/**
 * Stores what was detected between two days. A day someone corrected keeps
 * their number. Days with nothing to say are only written if a row exists.
 */
export async function storeDetected(
  userId: string,
  from: string,
  to: string,
  found: Map<string, Map<string, number>>,
) {
  if (!found.size) return;
  const rows = [...found].flatMap(([skillId, days]) =>
    [...days].filter(([day, m]) => m > 0 && day >= from && day <= to).map(([day, minutes]) => ({ skillId, day, minutes })),
  );
  await db.transaction(async (tx) => {
    await holdOn(tx, `check-ins:${userId}`);
    // Time that has since gone (a deleted activity, an untagged note).
    const kept = sql.join([sql`('', '')`, ...rows.map((r) => sql`(${r.skillId}, ${r.day})`)], sql`, `);
    await tx
      .update(skillCheckins)
      .set({ detectedMinutes: 0, minutes: sql`case when ${skillCheckins.corrected} then ${skillCheckins.minutes} else 0 end` })
      .where(
        and(
          eq(skillCheckins.userId, userId),
          inArray(skillCheckins.skillId, [...found.keys()]),
          gte(skillCheckins.day, from),
          lte(skillCheckins.day, to),
          sql`(${skillCheckins.skillId}::text, ${skillCheckins.day}::text) not in (${kept})`,
        ),
      );
    if (!rows.length) return;
    await tx
      .insert(skillCheckins)
      .values(rows.map((r) => ({ userId, skillId: r.skillId, day: r.day, detectedMinutes: r.minutes, minutes: r.minutes })))
      .onConflictDoUpdate({
        target: [skillCheckins.skillId, skillCheckins.day],
        set: {
          detectedMinutes: sql`excluded.detected_minutes`,
          minutes: sql`case when ${skillCheckins.corrected} then ${skillCheckins.minutes} else excluded.minutes end`,
          updatedAt: sql`now()`,
        },
      });
  });
}

export type CheckinRow = {
  skillId: string;
  name: string;
  hasSource: boolean;
  /** The stat this kind of practice belongs with. Null for one that's only entered by hand. */
  feeds: Feeds;
  minutes: number;
  detected: number;
};

export async function getDay(userId: string, day: string): Promise<{ rows: CheckinRow[]; confirmed: boolean }> {
  const [skills, rows] = await Promise.all([
    listSkills(userId),
    db.select().from(skillCheckins).where(and(eq(skillCheckins.userId, userId), eq(skillCheckins.day, day))),
  ]);
  return {
    confirmed: rows.some((r) => r.confirmed),
    rows: skills.map((s) => {
      const row = rows.find((r) => r.skillId === s.id);
      return {
        skillId: s.id,
        name: s.name,
        hasSource: s.sources.activities.length + s.sources.tagIds.length > 0,
        feeds: feedsOf(s.name, s.sources),
        minutes: row?.minutes ?? 0,
        detected: row?.detectedMinutes ?? 0,
      };
    }),
  };
}

/** Confirms a day. `edits` holds only the skills whose minutes were changed. */
export async function confirmDay(userId: string, day: string, today: string, edits: Map<string, number>) {
  if (day > today || day < addDays(today, -EDITABLE_DAYS)) {
    throw new HomeError(`Only the last ${EDITABLE_DAYS} days can be changed.`);
  }
  const skills = await listSkills(userId);
  if (!skills.length) throw new HomeError("Add a skill first.");
  if ([...edits.keys()].some((id) => !skills.some((s) => s.id === id))) {
    throw new HomeError("One of these skills is no longer tracked. Open the check-in again.");
  }
  await db.transaction(async (tx) => {
    // Counting hours writes these days too. Both wait here, and not for each other halfway.
    await holdOn(tx, `check-ins:${userId}`);
    for (const s of skills) {
      const minutes = edits.get(s.id);
      const edited = minutes === undefined ? {} : { minutes: Math.min(DAILY_CAP, minutes) };
      await tx
        .insert(skillCheckins)
        .values({ userId, skillId: s.id, day, ...edited, corrected: Boolean(minutes), confirmed: true })
        .onConflictDoUpdate({
          target: [skillCheckins.skillId, skillCheckins.day],
          set: {
            ...edited,
            // Putting the detected number back lets detection carry on.
            ...(minutes === undefined ? {} : { corrected: sql`${skillCheckins.detectedMinutes} <> ${edited.minutes}` }),
            confirmed: true,
            updatedAt: sql`now()`,
          },
        });
    }
  });
}

export async function isConfirmed(userId: string, day: string): Promise<boolean> {
  const [row] = await db
    .select({ day: skillCheckins.day })
    .from(skillCheckins)
    .where(and(eq(skillCheckins.userId, userId), eq(skillCheckins.day, day), eq(skillCheckins.confirmed, true)))
    .limit(1);
  return Boolean(row);
}

/** Whether they have ever confirmed a day. */
export async function hasCheckedIn(userId: string): Promise<boolean> {
  const found = await db
    .select({ day: skillCheckins.day })
    .from(skillCheckins)
    .where(and(eq(skillCheckins.userId, userId), eq(skillCheckins.confirmed, true)))
    .limit(1);
  return found.length > 0;
}

/** Minutes per skill between two days. */
export async function minutesBetween(userId: string, from: string, to: string): Promise<Map<string, number>> {
  const rows = await db
    .select({ skillId: skillCheckins.skillId, minutes: sql<number>`sum(${skillCheckins.minutes})::int` })
    .from(skillCheckins)
    .where(and(eq(skillCheckins.userId, userId), gte(skillCheckins.day, from), lte(skillCheckins.day, to)))
    .groupBy(skillCheckins.skillId);
  return new Map(rows.map((r) => [r.skillId, r.minutes]));
}

/** Minutes a day put into reading and studying skills, those no longer tracked included. */
export async function studyByDay(userId: string): Promise<Map<string, number>> {
  const [skills, sources] = await Promise.all([
    db.select({ id: masterySkills.id, name: masterySkills.name }).from(masterySkills).where(eq(masterySkills.userId, userId)),
    db.select().from(skillSources).where(eq(skillSources.userId, userId)),
  ]);
  const ids = skills
    .filter((s) => {
      const mine = sources.filter((x) => x.skillId === s.id);
      return feedsOf(s.name, { activities: mine.flatMap((x) => x.activity ?? []), tagIds: mine.flatMap((x) => x.tagId ?? []) }) === "knowledge";
    })
    .map((s) => s.id);
  if (!ids.length) return new Map();
  const rows = await db
    .select({ day: skillCheckins.day, minutes: sql<number>`least(${DAILY_CAP}::int, sum(${skillCheckins.minutes}))::int` })
    .from(skillCheckins)
    .where(and(eq(skillCheckins.userId, userId), inArray(skillCheckins.skillId, ids), gt(skillCheckins.minutes, 0)))
    .groupBy(skillCheckins.day);
  return new Map(rows.map((r) => [r.day, r.minutes]));
}

export type Practice = { minutes: number; first: string; last: string };

/** For each skill, what was put in since `from` and the first and last day of practice ever. */
export async function practiceSince(userId: string, from: string): Promise<Map<string, Practice>> {
  const rows = await db
    .select({
      skillId: skillCheckins.skillId,
      minutes: sql<number>`coalesce(sum(${skillCheckins.minutes}) filter (where ${skillCheckins.day} >= ${from}), 0)::int`,
      first: sql<string>`min(${skillCheckins.day})::text`,
      last: sql<string>`max(${skillCheckins.day})::text`,
    })
    .from(skillCheckins)
    .where(and(eq(skillCheckins.userId, userId), gt(skillCheckins.minutes, 0)))
    .groupBy(skillCheckins.skillId);
  return new Map(rows.map(({ skillId, ...r }) => [skillId, r]));
}

/** Minutes a day put into the skills they track now, each hour counted once. */
async function practiceByDay(userId: string, from: string, to: string, skills: Skill[]): Promise<Map<string, number>> {
  const rows = await db
    .select({ day: skillCheckins.day, skillId: skillCheckins.skillId, minutes: skillCheckins.minutes })
    .from(skillCheckins)
    .where(and(eq(skillCheckins.userId, userId), gte(skillCheckins.day, from), lte(skillCheckins.day, to), gt(skillCheckins.minutes, 0)));
  const days = new Map<string, Map<string, number>>();
  for (const r of rows) days.set(r.day, (days.get(r.day) ?? new Map()).set(r.skillId, r.minutes));
  const total = dayTotal(skills);
  return new Map([...days].map(([day, minutes]) => [day, total(minutes)]));
}

const sumOf = (days: Map<string, number>) => [...days.values()].reduce((a, b) => a + b, 0);

/** What those days come to together. Adding the skills up would count an hour two of them share twice. */
export const practiceTotal = async (userId: string, from: string, to: string, skills: Skill[]) =>
  sumOf(await practiceByDay(userId, from, to, skills));

/** Minutes in each of the last `weeks` weeks ending on `until`, the oldest first. For one skill, or all they track. */
export async function minutesByWeek(userId: string, until: string, weeks: number, skillId?: string): Promise<number[]> {
  const skills = (await listSkills(userId)).filter((s) => !skillId || s.id === skillId);
  const first = addDays(until, 1 - weeks * 7);
  const days = await practiceByDay(userId, first, until, skills);
  return Array.from({ length: weeks }, (_, i) =>
    sumOf(new Map([...days].filter(([day]) => Math.floor(daysBetween(first, day) / 7) === i))),
  );
}

/** Adds practice to a day, on top of what it has. The day still waits to be confirmed. */
export async function addPractice(userId: string, skillId: string, day: string, today: string, minutes: number) {
  if (day > today || day < addDays(today, -EDITABLE_DAYS)) throw new HomeError(`Only the last ${EDITABLE_DAYS} days can be changed.`);
  if (!(await listSkills(userId)).some((s) => s.id === skillId)) throw new HomeError("That skill is no longer tracked.");
  await db
    .insert(skillCheckins)
    .values({ userId, skillId, day, minutes: Math.min(DAILY_CAP, minutes), corrected: true })
    .onConflictDoUpdate({
      target: [skillCheckins.skillId, skillCheckins.day],
      set: { minutes: sql`least(${DAILY_CAP}::int, ${skillCheckins.minutes} + ${minutes}::int)`, corrected: true, updatedAt: sql`now()` },
    });
}

/** Minutes per skill and month since `from`, newest month first. */
export const minutesByMonth = (userId: string, from: string) =>
  db
    .select({
      skillId: skillCheckins.skillId,
      month: sql<string>`to_char(${skillCheckins.day}, 'YYYY-MM')`,
      minutes: sql<number>`sum(${skillCheckins.minutes})::int`,
    })
    .from(skillCheckins)
    .where(and(eq(skillCheckins.userId, userId), gte(skillCheckins.day, from), gt(skillCheckins.minutes, 0)))
    .groupBy(skillCheckins.skillId, sql`2`)
    .orderBy(sql`2 desc`);

/** Minutes per day for one skill, oldest first. */
export const skillDays = (userId: string, skillId: string, from: string) =>
  db
    .select({ day: skillCheckins.day, minutes: skillCheckins.minutes })
    .from(skillCheckins)
    .where(and(eq(skillCheckins.userId, userId), eq(skillCheckins.skillId, skillId), gte(skillCheckins.day, from)))
    .orderBy(asc(skillCheckins.day));

// ── levels ──────────────────────────────────────────────────────────────────

/** Records any level reached for the first time. */
export async function recordLevels(userId: string, day: string) {
  const reached = (await listSkills(userId)).map((s) => ({ skillId: s.id, level: levelAt(s.minutes) })).filter((s) => s.level > 0);
  if (!reached.length) return;
  const best = await db
    .select({ skillId: levelEvents.skillId, level: sql<number>`max(${levelEvents.level})::int` })
    .from(levelEvents)
    .where(eq(levelEvents.userId, userId))
    .groupBy(levelEvents.skillId);
  const fresh = reached.filter((r) => r.level > (best.find((b) => b.skillId === r.skillId)?.level ?? 0));
  if (fresh.length) await db.insert(levelEvents).values(fresh.map((f) => ({ userId, day, ...f }))).onConflictDoNothing();
}

export type LevelUp = { skillId: string; name: string; level: number; day: string };

const levelRows = () =>
  db
    .select({ skillId: levelEvents.skillId, name: masterySkills.name, level: levelEvents.level, day: levelEvents.day })
    .from(levelEvents)
    .innerJoin(masterySkills, eq(masterySkills.id, levelEvents.skillId));

/** Level-ups not celebrated yet, only the highest per skill. */
export async function unseenLevels(userId: string): Promise<LevelUp[]> {
  const rows = await levelRows()
    .where(and(eq(levelEvents.userId, userId), eq(levelEvents.seen, false), eq(masterySkills.archived, false)))
    .orderBy(desc(levelEvents.level));
  return rows.filter((r, i) => rows.findIndex((x) => x.skillId === r.skillId) === i);
}

export const markLevelsSeen = (userId: string) =>
  db.update(levelEvents).set({ seen: true }).where(and(eq(levelEvents.userId, userId), eq(levelEvents.seen, false)));

export const levelsBetween = (userId: string, from: string, to: string): Promise<LevelUp[]> =>
  levelRows()
    .where(and(eq(levelEvents.userId, userId), gte(levelEvents.day, from), lte(levelEvents.day, to)))
    .orderBy(desc(levelEvents.day), desc(levelEvents.level));

export const skillLevels = (userId: string, skillId: string): Promise<LevelUp[]> =>
  levelRows()
    .where(and(eq(levelEvents.userId, userId), eq(levelEvents.skillId, skillId)))
    .orderBy(desc(levelEvents.level));

// ── stats ───────────────────────────────────────────────────────────────────

export type StatValues = { strength: number | null; stamina: number | null; knowledge: number | null };

/** The scale numbers are on today. Earlier ones stay, but can't be compared with these. */
const SCALE = 2;

export async function saveSnapshot(userId: string, day: string, values: StatValues) {
  // A later run that couldn't reach Vitals must not erase the numbers, but one on another scale is replaced.
  const kept = (now: SQL, held: AnyPgColumn) => sql`case when ${statSnapshots.scale} = ${SCALE} then coalesce(${now}, ${held}) else ${now} end`;
  await db
    .insert(statSnapshots)
    .values({ userId, day, ...values, scale: SCALE })
    .onConflictDoUpdate({
      target: [statSnapshots.userId, statSnapshots.day],
      set: {
        strength: kept(sql`excluded.strength`, statSnapshots.strength),
        stamina: kept(sql`excluded.stamina`, statSnapshots.stamina),
        knowledge: kept(sql`excluded.knowledge`, statSnapshots.knowledge),
        scale: SCALE,
      },
    });
}

/** The earliest snapshot between two days that knows Knowledge. */
export async function firstSnapshot(userId: string, from: string, to: string): Promise<(StatValues & { day: string }) | null> {
  const [row] = await db
    .select()
    .from(statSnapshots)
    .where(and(eq(statSnapshots.userId, userId), eq(statSnapshots.scale, SCALE), isNotNull(statSnapshots.knowledge), gte(statSnapshots.day, from), lte(statSnapshots.day, to)))
    .orderBy(asc(statSnapshots.day))
    .limit(1);
  return row ?? null;
}

/** The latest snapshot on or before `day`, no more than a week older than it. */
export async function snapshotAt(userId: string, day: string): Promise<StatValues | null> {
  const [row] = await db
    .select()
    .from(statSnapshots)
    .where(and(eq(statSnapshots.userId, userId), eq(statSnapshots.scale, SCALE), lte(statSnapshots.day, day), gte(statSnapshots.day, addDays(day, -7))))
    .orderBy(desc(statSnapshots.day))
    .limit(1);
  return row ?? null;
}

/** Each night's Knowledge since `from`, oldest first. */
export const knowledgeSince = (userId: string, from: string): Promise<{ date: string; value: number }[]> =>
  db
    .select({ date: statSnapshots.day, value: sql<number>`${statSnapshots.knowledge}` })
    .from(statSnapshots)
    .where(and(eq(statSnapshots.userId, userId), eq(statSnapshots.scale, SCALE), isNotNull(statSnapshots.knowledge), gte(statSnapshots.day, from)))
    .orderBy(asc(statSnapshots.day));
