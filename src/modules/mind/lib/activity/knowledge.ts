import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { directoryFlashcards } from "@/modules/mind/db/schema";
import { scoreKnowledge, type Knowledge } from "@/modules/mind/lib/srs/knowledge";

export async function getKnowledge(userId: string, now = new Date()): Promise<Knowledge> {
  const cards = await db
    .select({
      stability: directoryFlashcards.stability,
      intervalDays: directoryFlashcards.intervalDays,
      lastReviewedAt: directoryFlashcards.lastReviewedAt,
      dueDate: directoryFlashcards.dueDate,
    })
    .from(directoryFlashcards)
    .where(eq(directoryFlashcards.userId, userId));
  return scoreKnowledge(cards, now);
}
