import { retrievability } from "./fsrs";

// How many well-learned cards make a Knowledge of 100, and how long a memory
// must last to count in full. My starting points: revisit them after a month of
// real reviews.
const FULL_CARDS = 1000;
const LASTING_DAYS = 30;
const ENOUGH_CARDS = 10;
/** Reading says less about what stays than a card does, so it adds a little and never more than this. */
export const READING_POINTS = 10;
const FULL_READING_HOURS = 100;
// Someone who only reads has a Knowledge too, once it's a habit.
const ENOUGH_READING_HOURS = 10;

export type CardMemory = {
  stability: number | null;
  intervalDays: number;
  lastReviewedAt: Date | null;
  dueDate: Date;
};

export type Knowledge = { value: number | null; coverage: number; trusted: boolean; progress: string | null };

/**
 * 0–100 from what the flashcards say is still remembered. Each reviewed card
 * counts its chance of recall today, scaled down while the memory is young. The
 * square root matches skill levels: the first cards move it most. Hours of
 * reading come on top, the first ones worth the most here too.
 */
export function scoreKnowledge(cards: CardMemory[], now: Date, readingMinutes = 0): Knowledge {
  let reviewed = 0;
  let known = 0;
  for (const c of cards) {
    // Cards from before FSRS only have the old interval, which is close enough.
    const stability = c.stability ?? (c.intervalDays || null);
    if (!stability) continue;
    const last = c.lastReviewedAt?.getTime() ?? c.dueDate.getTime() - c.intervalDays * 86_400_000;
    reviewed += 1;
    known += retrievability((now.getTime() - last) / 86_400_000, stability) * Math.min(1, stability / LASTING_DAYS);
  }
  const hours = readingMinutes / 60;
  const trusted = reviewed >= ENOUGH_CARDS || hours >= ENOUGH_READING_HOURS;
  const read = READING_POINTS * Math.sqrt(Math.min(1, hours / FULL_READING_HOURS));
  return {
    value: trusted ? Math.min(100, Math.round(100 * Math.sqrt(known / FULL_CARDS) + read)) : null,
    coverage: Math.min(1, Math.max(reviewed / ENOUGH_CARDS, hours / ENOUGH_READING_HOURS)),
    trusted,
    progress: trusted ? null : `${reviewed} of ${ENOUGH_CARDS} cards reviewed`,
  };
}
