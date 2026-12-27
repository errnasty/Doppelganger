import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { directoryFlashcards, flashcardReviews } from "@/modules/mind/db/schema";
import { qualityToRating, scheduleFsrs, seedFromSm2 } from "./fsrs";

export type Grade = { id: string; quality: number; seconds?: number; reviewedAt?: string; reviewId?: string };

/** Counts one review and works out when the card comes back. False when there is no such card. */
export async function gradeCard(userId: string, grade: Grade): Promise<boolean> {
  return db.transaction(async (tx) => {
    const theirs = and(eq(directoryFlashcards.id, grade.id), eq(directoryFlashcards.userId, userId));
    // Locked: two reviews of one card at once would both start from the same place.
    const [card] = await tx.select().from(directoryFlashcards).where(theirs).for("update");
    if (!card) return false;

    // Sent again because the first answer never got back.
    if (grade.reviewId) {
      const [counted] = await tx
        .select({ id: flashcardReviews.id })
        .from(flashcardReviews)
        .where(and(eq(flashcardReviews.id, grade.reviewId), eq(flashcardReviews.userId, userId)));
      if (counted) return true;
    }

    const now = new Date();
    const rating = qualityToRating(grade.quality);
    // Cards from before FSRS have no stability: what they had seeds it. A card
    // never reviewed starts fresh.
    const reviewedBefore = card.lastReviewedAt != null || card.repetitions > 0;
    const state =
      card.stability != null && card.difficulty != null
        ? { stability: card.stability, difficulty: card.difficulty }
        : reviewedBefore
          ? seedFromSm2(card.ease, card.intervalDays)
          : null;
    // Older cards don't say when they were last reviewed: about one interval before they fell due.
    const lastReview =
      card.lastReviewedAt ??
      (reviewedBefore ? new Date(card.dueDate.getTime() - card.intervalDays * 86_400_000) : now);
    const elapsedDays = Math.max(0, (now.getTime() - lastReview.getTime()) / 86_400_000);
    // With the last interval, so that a right answer never brings a card back sooner than last time.
    const next = scheduleFsrs(state, rating, elapsedDays, now, card.intervalDays);

    await tx
      .update(directoryFlashcards)
      .set({
        stability: next.stability,
        difficulty: next.difficulty,
        lapses: card.lapses + (next.lapsed ? 1 : 0),
        lastReviewedAt: now,
        // Still read by the stats.
        intervalDays: next.intervalDays,
        repetitions: next.lapsed ? 0 : card.repetitions + 1,
        dueDate: next.dueDate,
        updatedAt: now,
      })
      .where(theirs);
    // An offline review keeps its own time, unless that device's clock is ahead.
    const answeredAt = grade.reviewedAt ? new Date(grade.reviewedAt) : now;
    await tx.insert(flashcardReviews).values({
      id: grade.reviewId,
      userId,
      cardId: card.id,
      itemId: card.itemId,
      rating,
      durationSeconds: grade.seconds ?? null,
      reviewedAt: answeredAt < now ? answeredAt : now,
    });
    return true;
  });
}
