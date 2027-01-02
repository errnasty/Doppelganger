import { along, FURTHEST } from "./normal";

/**
 * Three figures no study was found for, on scales of this app's own. So that a
 * guess never costs anyone anything they can only raise a score, and none of
 * them is worth more than this on its own.
 */
export const MOST_POINTS = 80;
const worth = (points: number) => ((Math.min(MOST_POINTS, points) - 50) / 50) * FURTHEST;

/** Flashcards still remembered: 50 are worth 50 points, and every four times as many 19 more. */
export const remembered = (cards: number) => (cards <= 0 ? -Infinity : worth(50 + 18.75 * (Math.log(cards / 50) / Math.log(4))));
/** Weight times repetitions a week, in body weights: 50 are worth 62.5 points, and twice as many 12.5 more. */
export const weeklyVolume = (bodyweights: number) => (bodyweights <= 0 ? -Infinity : worth(62.5 + 12.5 * Math.log2(bodyweights / 50)));
/** Training load over 42 days. */
export const trainingLoad = (load: number) => worth(along([[0, 43.75], [25, 56.25], [50, 68.75], [80, 81.25]], load));
