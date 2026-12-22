import "server-only";
import { and, eq, gte, lt, lte, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { addDays } from "@/lib/days";
import { flashcardReviews, readingSessions } from "@/modules/mind/db/schema";

export type MindWeek = { readingMinutes: number; cardsReviewed: number };

/** Reading and flashcards in the seven days ending on `end`, in the person's timezone. */
export async function getMindWeek(userId: string, end: string, timezone: string): Promise<MindWeek> {
  const start = addDays(end, -6);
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
