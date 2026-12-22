import "server-only";
import { and, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { directoryFlashcards, flashcardReviews, readingSessions } from "@/modules/mind/db/schema";

export type MindWeek = { readingMinutes: number; cardsReviewed: number; cardsDue: number };

/** The last seven days in Mind, plus the flashcards due now. */
export async function getMindWeek(userId: string, now = new Date()): Promise<MindWeek> {
  const since = new Date(now.getTime() - 6 * 86_400_000);
  const [reading, reviews, due] = await Promise.all([
    db
      .select({ seconds: sql<number>`coalesce(sum(${readingSessions.activeSeconds}), 0)::int` })
      .from(readingSessions)
      .where(
        and(
          eq(readingSessions.userId, userId),
          gte(readingSessions.day, since.toISOString().slice(0, 10)),
        ),
      ),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(flashcardReviews)
      .where(and(eq(flashcardReviews.userId, userId), gte(flashcardReviews.reviewedAt, since))),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(directoryFlashcards)
      .where(and(eq(directoryFlashcards.userId, userId), lte(directoryFlashcards.dueDate, now))),
  ]);
  return {
    readingMinutes: Math.round(reading[0].seconds / 60),
    cardsReviewed: reviews[0].n,
    cardsDue: due[0].n,
  };
}
