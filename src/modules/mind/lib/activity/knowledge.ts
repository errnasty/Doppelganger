import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { addDays, dayIn } from "@/lib/days";
import { getTimezone } from "@/lib/profile/timezone";
import { directoryFlashcards, readingSessions } from "@/modules/mind/db/schema";
import { scoreKnowledge, type Knowledge } from "@/modules/mind/lib/srs/knowledge";
import { type Logged, together } from "./logged";

/** Less than this in a day is passing through. */
const NEWS_SECONDS = 60;

export async function getKnowledge(userId: string, { now = new Date(), logged }: { now?: Date; logged?: Logged } = {}): Promise<Knowledge> {
  const [cards, read, timezone] = await Promise.all([
    db
      .select({
        stability: directoryFlashcards.stability,
        intervalDays: directoryFlashcards.intervalDays,
        lastReviewedAt: directoryFlashcards.lastReviewedAt,
        dueDate: directoryFlashcards.dueDate,
      })
      .from(directoryFlashcards)
      .where(eq(directoryFlashcards.userId, userId)),
    db
      .select({
        day: readingSessions.day,
        seconds: sql<number>`sum(${readingSessions.activeSeconds})::int`,
        news: sql<number>`coalesce(sum(${readingSessions.activeSeconds}) filter (where ${readingSessions.itemKind} <> 'directory_item'), 0)::int`,
      })
      .from(readingSessions)
      .where(eq(readingSessions.userId, userId))
      .groupBy(readingSessions.day),
    getTimezone(userId),
  ]);
  const days = together(new Map(read.map((r) => [r.day, r.seconds])), logged);
  // The seven days before today, and today on top: a new day adds before it can take away.
  const since = addDays(dayIn(timezone, now), -7);
  return scoreKnowledge(cards, now, {
    minutes: [...days.values()].reduce((sum, s) => sum + s, 0) / 60,
    newsDays: read.filter((r) => r.day >= since && r.news >= NEWS_SECONDS).length,
  });
}
