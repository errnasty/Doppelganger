import "server-only";
import { and, asc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { addDays } from "@/lib/days";
import { trainingGoals, trainingSessions, trainingSuggestions } from "@/modules/body/db/schema";
import { mondayOf, PLAN_DAYS, print, type Own } from "./rules";
import { goalsSchema, NO_GOALS, type Change, type Goals, type OutlineWeek, type Session } from "./schema";

type Row = typeof trainingSessions.$inferSelect;
const plain = ({ kind, title, minutes, exercises }: Session): Session => ({ kind, title, minutes, exercises });
const toOwn = (r: Row): Own => ({ ...plain(r), day: r.day, watch: !r.watchId ? null : r.watchSaid === print(r) ? "sent" : "old" });
const mine = (userId: string, day: string) => and(eq(trainingSessions.userId, userId), eq(trainingSessions.day, day));

export async function sessionsBetween(userId: string, from: string, to: string): Promise<Own[]> {
  const rows = await db
    .select()
    .from(trainingSessions)
    .where(and(eq(trainingSessions.userId, userId), gte(trainingSessions.day, from), lte(trainingSessions.day, to)))
    .orderBy(asc(trainingSessions.day));
  return rows.map(toOwn);
}

export async function sessionOn(userId: string, day: string) {
  const [row] = await db.select().from(trainingSessions).where(mine(userId, day));
  return row ? { ...toOwn(row), watchId: row.watchId } : null;
}

export type Kept = { goals: Goals; saved: boolean; outline: OutlineWeek[]; sent: string[]; seen: Record<string, string> };

export async function getGoals(userId: string): Promise<Kept> {
  const [row] = await db.select().from(trainingGoals).where(eq(trainingGoals.userId, userId));
  if (!row) return { goals: NO_GOALS, saved: false, outline: [], sent: [], seen: {} };
  return { goals: goalsSchema.parse(row), saved: row.savedAt !== null, outline: row.outline, sent: row.watchIds, seen: row.garminSeen };
}

const change = (userId: string, set: Partial<Omit<typeof trainingGoals.$inferInsert, "userId">>) =>
  db
    .insert(trainingGoals)
    .values({ userId, ...set })
    .onConflictDoUpdate({ target: trainingGoals.userId, set });

export const saveGoals = (userId: string, goals: Goals) => change(userId, { ...goals, savedAt: new Date() });
export const keepOutline = (userId: string, outline: OutlineWeek[]) => change(userId, { outline });
export const keepSeen = (userId: string, garminSeen: Record<string, string>) => change(userId, { garminSeen });

/** What the plan holds now: this week and the next, what they train for, and a change waiting for an answer. */
export async function getPlan(userId: string, today: string) {
  const start = mondayOf(today);
  const [kept, sessions, [waiting]] = await Promise.all([
    getGoals(userId),
    sessionsBetween(userId, start, addDays(start, PLAN_DAYS - 1)),
    db.select().from(trainingSuggestions).where(eq(trainingSuggestions.userId, userId)),
  ]);
  // A day that has passed can't be changed any more, nor one that says so already.
  const now = new Map(sessions.map((s) => [s.day, s]));
  const changes = (waiting?.changes ?? []).filter((c) => c.day >= today && print(now.get(c.day)) !== print(c.session));
  return { ...kept, sessions, suggestion: waiting && changes.length ? { answer: waiting.answer, changes, limits: waiting.limits } : null };
}
export type Plan = Awaited<ReturnType<typeof getPlan>>;

/** For Home and Ask: whether a change is waiting for an answer. */
export async function isWaiting(userId: string, today: string): Promise<boolean> {
  const [row] = await db.select({ changes: trainingSuggestions.changes }).from(trainingSuggestions).where(eq(trainingSuggestions.userId, userId));
  return Boolean(row?.changes.some((c) => c.day >= today));
}

/**
 * Puts changes into the plan, all or none. Answers with what those days held,
 * to undo it with, Garmin's numbers for sessions that are gone, and the days
 * Garmin has an earlier version of.
 */
export async function putChanges(userId: string, changes: Change[]): Promise<{ before: Change[]; gone: string[]; old: string[] }> {
  return db.transaction(async (tx) => {
    const days = changes.map((c) => c.day);
    const rows = await tx
      .select()
      .from(trainingSessions)
      .where(and(eq(trainingSessions.userId, userId), inArray(trainingSessions.day, days)))
      .for("update");
    const was = new Map(rows.map((r) => [r.day, r]));
    const gone: string[] = [];
    const old: string[] = [];
    for (const { day, session } of changes) {
      if (session) {
        const set = plain(session);
        const there = was.get(day);
        if (there?.watchId && there.watchSaid !== print(session)) old.push(day);
        await tx.insert(trainingSessions).values({ userId, day, ...set }).onConflictDoUpdate({ target: [trainingSessions.userId, trainingSessions.day], set });
      } else {
        const id = was.get(day)?.watchId;
        if (id) gone.push(id);
        await tx.delete(trainingSessions).where(mine(userId, day));
      }
    }
    await tx.delete(trainingSuggestions).where(eq(trainingSuggestions.userId, userId));
    return { before: days.map((day) => ({ day, session: was.has(day) ? plain(was.get(day)!) : null })), gone, old };
  });
}

/** Remembers a workout that is on their watch now. Its number stays known for good: Garmin's calendar tells of it too. False when the plan has nothing on that day any more. */
export async function keepSent(userId: string, day: string, watchId: string, session: Session): Promise<boolean> {
  return db.transaction(async (tx) => {
    const kept = await tx.update(trainingSessions).set({ watchId, watchSaid: print(session) }).where(mine(userId, day)).returning({ day: trainingSessions.day });
    await tx
      .insert(trainingGoals)
      .values({ userId, watchIds: [watchId] })
      .onConflictDoUpdate({ target: trainingGoals.userId, set: { watchIds: sql`array_append(${trainingGoals.watchIds}, ${watchId})` } });
    return kept.length > 0;
  });
}

export const suggestLater = (userId: string, { answer, changes, limits }: { answer: string; changes: Change[]; limits: string[] }) =>
  db
    .insert(trainingSuggestions)
    .values({ userId, answer, changes, limits })
    .onConflictDoUpdate({ target: trainingSuggestions.userId, set: { answer, changes, limits, createdAt: new Date() } });

export const dropSuggestion = (userId: string) => db.delete(trainingSuggestions).where(eq(trainingSuggestions.userId, userId));
