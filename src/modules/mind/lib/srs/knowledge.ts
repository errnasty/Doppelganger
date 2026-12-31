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
/** Keeping up with the news, for a full week of days with the brief or the feeds. */
export const NEWS_POINTS = 5;
const NEWS_DAYS = 7;

export type CardMemory = {
  stability: number | null;
  intervalDays: number;
  lastReviewedAt: Date | null;
  dueDate: Date;
};

export type Knowledge = { value: number | null; coverage: number; trusted: boolean; progress: string | null; parts: { cards: number; reading: number; news: number } };
/** Minutes read in all, and on how many of the last days the news was. */
export type Read = { minutes: number; newsDays: number };

/**
 * 0–100 from what the flashcards say is still remembered. Each reviewed card
 * counts its chance of recall today, scaled down while the memory is young. The
 * square root matches skill levels: the first cards move it most. Hours of
 * reading come on top, the first ones worth the most here too, and so do the
 * days someone kept up with the news.
 */
export function scoreKnowledge(cards: CardMemory[], now: Date, { minutes, newsDays }: Read = { minutes: 0, newsDays: 0 }): Knowledge {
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
  const hours = minutes / 60;
  const trusted = reviewed >= ENOUGH_CARDS || hours >= ENOUGH_READING_HOURS;
  const parts = {
    cards: 100 * Math.sqrt(known / FULL_CARDS),
    reading: READING_POINTS * Math.sqrt(Math.min(1, hours / FULL_READING_HOURS)),
    news: NEWS_POINTS * Math.min(1, newsDays / NEWS_DAYS),
  };
  return {
    value: trusted ? Math.min(100, Math.round(parts.cards + parts.reading + parts.news)) : null,
    coverage: Math.min(1, Math.max(reviewed / ENOUGH_CARDS, hours / ENOUGH_READING_HOURS)),
    trusted,
    parts,
    // The one of the two ways there that is furthest along.
    progress: trusted ? null : Math.floor(hours) / ENOUGH_READING_HOURS > reviewed / ENOUGH_CARDS ? `${Math.floor(hours)} of ${ENOUGH_READING_HOURS} hours read` : `${reviewed} of ${ENOUGH_CARDS} cards reviewed`,
  };
}
