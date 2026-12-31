import { needsNothing } from "./equipment";

/** Between sets, in seconds. METHOD (limits.ts) says after which studies. */
const REST = { heaviest: 180, heavy: 120, lighter: 90, light: 60 };
const HEAVY = new Set(["SQUAT", "DEADLIFT", "BENCH_PRESS", "SHOULDER_PRESS", "ROW", "PULL_UP"]);
const FEWEST_REPS = 5;
const FEW_REPS = 8;

type Done = { category: string | null; exercise: string | null; reps: number | null; weight_kg: number | null };

/** How long to rest between sets of this. Long after a heavy one, also when its weight isn't known yet. */
export function restFor({ category, exercise, reps, weight_kg }: Done): number {
  if (!reps || needsNothing({ exercise: exercise ?? "", weight_kg, reps })) return REST.light;
  if (!HEAVY.has(category ?? "") || reps > FEW_REPS) return REST.lighter;
  return reps <= FEWEST_REPS ? REST.heaviest : REST.heavy;
}

/** The same for sets that differ, by the heaviest of them. Null for one nobody named, or a single set. */
export function restForSets(sets: Done[]): number | null {
  if (sets.length < 2 || !(sets[0].exercise || sets[0].category)) return null;
  return restFor(sets.reduce((most, s) => ((s.weight_kg ?? 0) > (most.weight_kg ?? 0) ? s : most)));
}

/** "2 min", "90 s" */
export const restSaid = (s: number) => (s % 60 ? `${s} s` : `${s / 60} min`);
/** "1:45" */
export const restTook = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

/** The middle one of the rests a watch timed. */
export function usualRest(sets: { rest_s?: number | null }[]): number | null {
  const known = sets.flatMap((s) => s.rest_s ?? []).sort((a, b) => a - b);
  return known.length ? known[Math.floor((known.length - 1) / 2)] : null;
}
