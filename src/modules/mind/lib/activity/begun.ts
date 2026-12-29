import "server-only";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/lib/db";
import { askMessages, directoryItems, flashcardReviews } from "@/modules/mind/db/schema";

/** What someone has already done in Mind: kept anything, asked anything, and reviewed a card after `since`. */
export async function hasBegun(userId: string, since: Date): Promise<{ kept: boolean; asked: boolean; reviewed: boolean }> {
  const [kept, asked, reviewed] = await Promise.all([
    db.select({ id: directoryItems.id }).from(directoryItems).where(eq(directoryItems.userId, userId)).limit(1),
    db.select({ id: askMessages.id }).from(askMessages).where(eq(askMessages.userId, userId)).limit(1),
    db
      .select({ id: flashcardReviews.id })
      .from(flashcardReviews)
      .where(and(eq(flashcardReviews.userId, userId), gt(flashcardReviews.reviewedAt, since)))
      .limit(1),
  ]);
  return { kept: kept.length > 0, asked: asked.length > 0, reviewed: reviewed.length > 0 };
}
