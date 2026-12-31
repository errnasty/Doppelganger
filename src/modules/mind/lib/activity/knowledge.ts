import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { directoryFlashcards, readingSessions } from "@/modules/mind/db/schema";
import { scoreKnowledge, type Knowledge } from "@/modules/mind/lib/srs/knowledge";
import { type Logged, together } from "./logged";

export async function getKnowledge(userId: string, { now = new Date(), logged }: { now?: Date; logged?: Logged } = {}): Promise<Knowledge> {
  const [cards, read] = await Promise.all([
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
      .select({ day: readingSessions.day, seconds: sql<number>`sum(${readingSessions.activeSeconds})::int` })
      .from(readingSessions)
      .where(eq(readingSessions.userId, userId))
      .groupBy(readingSessions.day),
  ]);
  const days = together(new Map(read.map((r) => [r.day, r.seconds])), logged);
  return scoreKnowledge(cards, now, [...days.values()].reduce((sum, s) => sum + s, 0) / 60);
}
