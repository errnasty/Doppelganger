// Square-root pacing: level L takes L² hours, so level 100 is 10,000 hours.
// Early levels come quickly and each one takes longer than the last.

export const MAX_LEVEL = 100;

const RANKS = [
  { from: 100, name: "Master" },
  { from: 70, name: "Virtuoso" },
  { from: 50, name: "Expert" },
  { from: 35, name: "Adept" },
  { from: 20, name: "Journeyman" },
  { from: 10, name: "Apprentice" },
  { from: 0, name: "Novice" },
];

export const levelAt = (minutes: number) => Math.min(MAX_LEVEL, Math.floor(Math.sqrt(minutes / 60)));
export const minutesFor = (level: number) => level * level * 60;
export const rankOf = (level: number) => RANKS.find((r) => level >= r.from)!.name;
/** Whether reaching this level is also a new rank. */
export const startsRank = (level: number) => level > 0 && RANKS.some((r) => r.from === level);

/** How far from this level to the next, 0–1, and the minutes still to go. */
export function progress(minutes: number): { level: number; fraction: number; left: number } {
  const level = levelAt(minutes);
  if (level === MAX_LEVEL) return { level, fraction: 1, left: 0 };
  const [from, to] = [minutesFor(level), minutesFor(level + 1)];
  return { level, fraction: (minutes - from) / (to - from), left: to - minutes };
}
