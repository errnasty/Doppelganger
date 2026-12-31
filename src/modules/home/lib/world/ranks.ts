import { ADULTS } from "./norms";

/** Each rank and the share of adults at or above where it starts. */
export const RANKS = [
  { id: "bronze", name: "Bronze", top: 1 },
  { id: "silver", name: "Silver", top: 0.5 },
  { id: "gold", name: "Gold", top: 0.25 },
  { id: "platinum", name: "Platinum", top: 0.1 },
  { id: "moon", name: "Moon", top: 0.03 },
  { id: "earth", name: "Earth", top: 0.01 },
  { id: "sun", name: "Sun", top: 0.002 },
] as const;
export type RankId = (typeof RANKS)[number]["id"];

/** Three steps inside each rank: III is where it starts, I is just below the next. */
const STEPS = 3;
const NUMERALS = ["III", "II", "I"];
/** The sun has no rank above it to share the way to. */
const LAST = 0.0005;

export type Rank = {
  /** Which of RANKS, from 0. */
  tier: number;
  /** 1, 2 or 3: how many stones it has. */
  step: number;
  id: RankId;
  /** "Gold II" */
  name: string;
};

const startOf = (at: number) => {
  const [tier, step] = [Math.floor(at / STEPS), at % STEPS];
  const from = RANKS[tier].top;
  // Shares shrink by the same factor each step, as the ranks themselves roughly do.
  return from * ((RANKS[tier + 1]?.top ?? LAST) / from) ** (step / STEPS);
};
const TOTAL = RANKS.length * STEPS;
const rankAt = (at: number): Rank => {
  const [tier, step] = [Math.floor(at / STEPS), at % STEPS];
  return { tier, step: step + 1, id: RANKS[tier].id, name: `${RANKS[tier].name} ${NUMERALS[step]}` };
};

/** The rank of someone in the top `share` of adults. */
export function rankOf(share: number): Rank {
  let at = 0;
  // A hair's width, so that reaching a rank exactly counts as reaching it.
  while (at + 1 < TOTAL && share <= startOf(at + 1) * 1.0001) at++;
  return rankAt(at);
}

/** How far up a rank is among all the steps, from 0: what `rank_seen` remembers. */
export const placeOf = (rank: Rank) => rank.tier * STEPS + rank.step - 1;
export const TOP_PLACE = TOTAL - 1;

/** Something to celebrate: another rank, or a step inside the same one. `was` is the rank before it. */
export type Arrival = { kind: "rank" | "step"; rank: Rank; was: number | null };
/** What there is to celebrate for someone last shown the place `seen`. */
export function arrivalOf(rank: Rank, seen: number | null): Arrival | null {
  if (seen === null) return { kind: "rank", rank, was: null };
  if (placeOf(rank) <= seen) return null;
  const was = Math.floor(seen / STEPS);
  return { kind: rank.tier > was ? "rank" : "step", rank, was };
}

/** The next step up, and the share it starts at. Null at the very top. */
export function nextAfter(rank: Rank): { rank: Rank; share: number } | null {
  const at = rank.tier * STEPS + rank.step;
  return at < TOTAL ? { rank: rankAt(at), share: startOf(at) } : null;
}

/** "Top 4%", "Top 0.3%". */
export function topShare(share: number): string {
  const percent = share * 100;
  if (percent >= 99.5) return "Top 100%";
  return `Top ${percent < 0.1 ? percent.toFixed(2) : percent < 1 ? percent.toFixed(1) : Math.round(percent)}%`;
}

/** "Top 940 million in the world". Two figures, because more would claim too much. */
export function topPeople(share: number): string {
  const people = Number((share * ADULTS).toPrecision(2));
  return `Top ${people >= 1e9 ? `${(people / 1e9).toFixed(1)} billion` : `${Math.round(people / 1e6)} million`} in the world`;
}
