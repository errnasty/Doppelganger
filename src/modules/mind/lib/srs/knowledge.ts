import { retrievability } from "./fsrs";

// How many well-learned cards make a Knowledge of 100, and how long a memory
// must last to count in full. My starting points: revisit them after a month of
// real reviews.
const FULL_CARDS = 1000;
const LASTING_DAYS = 30;
const ENOUGH_CARDS = 10;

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
 * square root matches skill levels: the first cards move it most.
 */
export function scoreKnowledge(cards: CardMemory[], now: Date): Knowledge {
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
  const trusted = reviewed >= ENOUGH_CARDS;
  return {
    value: trusted ? Math.min(100, Math.round(100 * Math.sqrt(known / FULL_CARDS))) : null,
    coverage: Math.min(1, reviewed / ENOUGH_CARDS),
    trusted,
    progress: trusted ? null : `${reviewed} of ${ENOUGH_CARDS} cards reviewed`,
  };
}
