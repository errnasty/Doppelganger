import "server-only";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/lib/db";
import { directoryItems, flashcardReviews } from "@/modules/mind/db/schema";

/** What someone has already done in Mind: kept anything, and reviewed a card after `since`. */
export async function hasBegun(userId: string, since: Date): Promise<{ kept: boolean; reviewed: boolean }> {
  const [kept, reviewed] = await Promise.all([
    db.select({ id: directoryItems.id }).from(directoryItems).where(eq(directoryItems.userId, userId)).limit(1),
    db
      .select({ id: flashcardReviews.id })
      .from(flashcardReviews)
      .where(and(eq(flashcardReviews.userId, userId), gt(flashcardReviews.reviewedAt, since)))
      .limit(1),
  ]);
  return { kept: kept.length > 0, reviewed: reviewed.length > 0 };
}
