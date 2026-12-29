import "server-only";
import { and, asc, eq, gte, lt, lte, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { addDays } from "@/lib/days";
import { directoryItems, flashcardReviews, readingSessions } from "@/modules/mind/db/schema";

export type MindWeek = { readingMinutes: number; cardsReviewed: number };

/** Seconds of reading on each day there was any. */
export async function getReadingDays(userId: string, from: string, to: string): Promise<Map<string, number>> {
  const rows = await db
    .select({ day: readingSessions.day, seconds: sql<number>`sum(${readingSessions.activeSeconds})::int` })
    .from(readingSessions)
    .where(and(eq(readingSessions.userId, userId), gte(readingSessions.day, from), lte(readingSessions.day, to)))
    .groupBy(readingSessions.day);
  return new Map(rows.map((r) => [r.day, r.seconds]));
}

/** Reading and flashcards in the seven days ending on `end`, in the person's timezone. */
export const getMindWeek = (userId: string, end: string, timezone: string): Promise<MindWeek> => getMindBetween(userId, addDays(end, -6), end, timezone);

const KINDS = { saved_article: "Article", uploaded_document: "Document", user_note: "Note" } as const;

/** What was added to the Directory on a day, in the person's timezone. */
export async function getKeptOn(userId: string, day: string, timezone: string): Promise<{ id: string; title: string; what: string }[]> {
  const midnight = (d: string) => sql`(${d}::date::timestamp at time zone ${timezone})`;
  const rows = await db
    .select({ id: directoryItems.id, title: directoryItems.title, kind: directoryItems.kind })
    .from(directoryItems)
    .where(and(eq(directoryItems.userId, userId), gte(directoryItems.createdAt, midnight(day)), lt(directoryItems.createdAt, midnight(addDays(day, 1)))))
    .orderBy(asc(directoryItems.createdAt))
    .limit(20);
  return rows.map(({ kind, ...r }) => ({ ...r, what: KINDS[kind] }));
}

/** Reading and flashcards from `start` to `end`, both included. */
export async function getMindBetween(userId: string, start: string, end: string, timezone: string): Promise<MindWeek> {
  const midnight = (day: string) => sql`(${day}::date::timestamp at time zone ${timezone})`;
  const [[reading], [reviews]] = await Promise.all([
    db
      .select({ seconds: sql<number>`coalesce(sum(${readingSessions.activeSeconds}), 0)::int` })
      .from(readingSessions)
      .where(and(eq(readingSessions.userId, userId), gte(readingSessions.day, start), lte(readingSessions.day, end))),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(flashcardReviews)
      .where(
        and(
          eq(flashcardReviews.userId, userId),
          gte(flashcardReviews.reviewedAt, midnight(start)),
          lt(flashcardReviews.reviewedAt, midnight(addDays(end, 1))),
        ),
      ),
  ]);
  return { readingMinutes: Math.round(reading.seconds / 60), cardsReviewed: reviews.n };
}
