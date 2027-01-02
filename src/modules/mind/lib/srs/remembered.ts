import { retrievability } from "./fsrs";

/** How long a memory must last to count in full. */
const LASTING_DAYS = 30;

export type CardMemory = {
  stability: number | null;
  intervalDays: number;
  lastReviewedAt: Date | null;
  dueDate: Date;
};

/**
 * How many flashcards are still remembered: each reviewed card counts its chance
 * of recall now, scaled down while the memory is young. Null before the first review.
 */
export function countRemembered(cards: CardMemory[], now: Date): number | null {
  let [reviewed, known] = [0, 0];
  for (const c of cards) {
    // Cards from before FSRS only have the old interval, which is close enough.
    const stability = c.stability ?? (c.intervalDays || null);
    if (!stability) continue;
    const last = c.lastReviewedAt?.getTime() ?? c.dueDate.getTime() - c.intervalDays * 86_400_000;
    reviewed += 1;
    known += retrievability((now.getTime() - last) / 86_400_000, stability) * Math.min(1, stability / LASTING_DAYS);
  }
  return reviewed ? Math.round(known) : null;
}
