import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { directoryFlashcards } from "@/modules/mind/db/schema";
import { reviewMinutes } from "@/modules/mind/lib/srs/pace";

/** Flashcards due by now, about how long they take, and how many there are at all. */
export async function getDueCards(userId: string): Promise<{ due: number; minutes: number; total: number }> {
  const [row] = await db
    .select({
      total: sql<number>`count(*)::int`,
      due: sql<number>`count(*) filter (where ${directoryFlashcards.dueDate} <= now())::int`,
    })
    .from(directoryFlashcards)
    .where(eq(directoryFlashcards.userId, userId));
  return { ...row, minutes: reviewMinutes(row.due) };
}
