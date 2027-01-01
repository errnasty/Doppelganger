import "server-only";
import { and, asc, desc, eq, gt, gte, inArray, isNotNull, isNull, lt, lte, max, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { addDays } from "@/lib/days";
import { trainingGoals, trainingMessages, trainingSessions, type Outcome } from "@/modules/body/db/schema";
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

export type Kept = { goals: Goals; saved: boolean; outline: OutlineWeek[]; sent: string[]; seen: Record<string, string>; remembered: string[]; rememberedTo: string | null };

export async function getGoals(userId: string): Promise<Kept> {
  const [row] = await db.select().from(trainingGoals).where(eq(trainingGoals.userId, userId));
  if (!row) return { goals: NO_GOALS, saved: false, outline: [], sent: [], seen: {}, remembered: [], rememberedTo: null };
  return { goals: goalsSchema.parse(row), saved: row.savedAt !== null, outline: row.outline, sent: row.watchIds, seen: row.garminSeen, remembered: row.remembered, rememberedTo: row.rememberedTo };
}

const change = (userId: string, set: Partial<Omit<typeof trainingGoals.$inferInsert, "userId">>) =>
  db
    .insert(trainingGoals)
    .values({ userId, ...set })
    .onConflictDoUpdate({ target: trainingGoals.userId, set });

export const saveGoals = (userId: string, goals: Goals) => change(userId, { ...goals, savedAt: new Date() });
export const keepOutline = (userId: string, outline: OutlineWeek[]) => change(userId, { outline });
export const keepSeen = (userId: string, garminSeen: Record<string, string>) => change(userId, { garminSeen });

type Reader = Pick<typeof db, "select">;
const open = (userId: string) => and(eq(trainingMessages.userId, userId), isNotNull(trainingMessages.changes), isNull(trainingMessages.outcome));
/** The suggestion that waits for an answer. There is one at most. */
const waitingFor = async (userId: string, from: Reader = db) => (await from.select().from(trainingMessages).where(open(userId)).orderBy(desc(trainingMessages.id)).limit(1)).at(0);

/** What the plan holds now: this week and the next, what they train for, and a change waiting for an answer. */
export async function getPlan(userId: string, today: string) {
  const start = mondayOf(today);
  const [kept, sessions, waiting] = await Promise.all([
    getGoals(userId),
    sessionsBetween(userId, start, addDays(start, PLAN_DAYS - 1)),
    waitingFor(userId),
  ]);
  // A day that has passed can't be changed any more, nor one that says so already.
  const now = new Map(sessions.map((s) => [s.day, s]));
  const changes = (waiting?.changes ?? []).filter((c) => c.day >= today && print(now.get(c.day)) !== print(c.session));
  return { ...kept, sessions, suggestion: waiting && changes.length ? { id: waiting.id, answer: waiting.said, changes, limits: waiting.limits } : null };
}
export type Plan = Awaited<ReturnType<typeof getPlan>>;

/** For Home and Ask: whether a change is waiting for an answer. */
export async function isWaiting(userId: string, today: string): Promise<boolean> {
  return Boolean((await waitingFor(userId))?.changes?.some((c) => c.day >= today));
}

/**
 * Puts changes into the plan, all or none. Answers with what those days held,
 * to undo it with, Garmin's numbers for sessions that are gone, and the days
 * Garmin has an earlier version of. `how`: whether they are what was suggested,
 * or undo that, which makes it wait again.
 */
export async function putChanges(userId: string, changes: Change[], how: "used" | "undone" | "other" = "other"): Promise<{ before: Change[]; gone: string[]; old: string[] }> {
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
    if (how === "undone") await reopen(tx, userId);
    else await settle(tx, userId, how === "used" ? "used" : "replaced");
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

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
/** Says what became of the suggestion that waited. */
const settle = (tx: Tx | typeof db, userId: string, outcome: Outcome) => tx.update(trainingMessages).set({ outcome }).where(open(userId));
async function reopen(tx: Tx, userId: string) {
  const [last] = await tx
    .select()
    .from(trainingMessages)
    .where(and(eq(trainingMessages.userId, userId), isNotNull(trainingMessages.changes)))
    .orderBy(desc(trainingMessages.id))
    .limit(1);
  if (last?.outcome === "used") await tx.update(trainingMessages).set({ outcome: null }).where(eq(trainingMessages.id, last.id));
}
export const dropSuggestion = (userId: string) => settle(db, userId, "kept");

export type Message = Omit<typeof trainingMessages.$inferSelect, "userId">;
type Said = { answer: string; changes: Change[]; limits: string[] };

/** The week whose conversation is open: this one, until something is said about the next. */
export async function chatWeek(userId: string, today: string): Promise<string> {
  const [row] = await db.select({ week: max(trainingMessages.week) }).from(trainingMessages).where(eq(trainingMessages.userId, userId));
  const now = mondayOf(today);
  return row?.week && row.week > now ? row.week : now;
}

/**
 * Keeps what the plan said, and what it was asked. What it suggests takes the
 * place of a suggestion that still waits; when it only answers, that one stays.
 */
export async function keepTalk(userId: string, week: string, { answer, changes, limits }: Said, asked?: string): Promise<void> {
  await db.transaction(async (tx) => {
    if (changes.length) await settle(tx, userId, "replaced");
    await tx.insert(trainingMessages).values([
      ...(asked ? [{ userId, week, who: "you" as const, said: asked }] : []),
      { userId, week, who: "plan", said: answer, changes: changes.length ? changes : null, limits },
    ]);
  });
}

const shown = ({ id, week, who, said, changes, limits, outcome }: typeof trainingMessages.$inferSelect): Message => ({ id, week, who, said, changes, limits, outcome });
/** More than anyone says in a week, and an end for someone who does. */
const MOST = 200;

/** One week's conversation, oldest first, after a suggestion from before it that still waits. */
export async function getChat(userId: string, week: string): Promise<Message[]> {
  const rows = await db
    .select()
    .from(trainingMessages)
    .where(and(eq(trainingMessages.userId, userId), or(eq(trainingMessages.week, week), and(lt(trainingMessages.week, week), open(userId)))))
    .orderBy(desc(trainingMessages.id))
    .limit(MOST);
  return rows.reverse().map(shown);
}

/** What was said before `week`, newest week first. `after`: only the weeks after this one. */
export async function earlierTalk(userId: string, week: string, after: string | null = null): Promise<{ week: string; messages: Message[] }[]> {
  const rows = await db
    .select()
    .from(trainingMessages)
    .where(and(eq(trainingMessages.userId, userId), lt(trainingMessages.week, week), after ? gt(trainingMessages.week, after) : undefined))
    .orderBy(desc(trainingMessages.id))
    .limit(MOST * 2);
  return [...Map.groupBy(rows, (r) => r.week)].sort(([a], [b]) => (a < b ? 1 : -1)).map(([of, all]) => ({ week: of, messages: all.reverse().map(shown) }));
}

export async function hasEarlier(userId: string, week: string): Promise<boolean> {
  const rows = await db.select({ id: trainingMessages.id }).from(trainingMessages).where(and(eq(trainingMessages.userId, userId), lt(trainingMessages.week, week))).limit(1);
  return rows.length > 0;
}

/** Keeps the notes of the weeks up to `to`, unless one was taken out while they were written. */
export async function keepRemembered(userId: string, was: string[], remembered: string[], to: string): Promise<void> {
  await db.insert(trainingGoals).values({ userId }).onConflictDoNothing();
  await db
    .update(trainingGoals)
    .set({ remembered, rememberedTo: to })
    .where(and(eq(trainingGoals.userId, userId), eq(trainingGoals.remembered, was)));
}
export const forgetNote = (userId: string, note: string) => db.update(trainingGoals).set({ remembered: sql`array_remove(${trainingGoals.remembered}, ${note})` }).where(eq(trainingGoals.userId, userId));
export const rememberNote = (userId: string, note: string) =>
  db.update(trainingGoals).set({ remembered: sql`array_append(array_remove(${trainingGoals.remembered}, ${note}), ${note})` }).where(eq(trainingGoals.userId, userId));
