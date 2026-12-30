import type { Exercise, Workout, WorkoutDetail } from "@/lib/vitals/types";
import type { WorkoutInput } from "@/modules/body/actions";

/** One exercise and its sets, as the logger edits them. */
export type SetRow = { key: number; reps: number | null; weight: number | null; seconds: number | null };
export type Block = {
  key: number;
  category: string | null;
  exercise: string | null;
  label: string;
  sets: SetRow[];
};

let nextKey = 1;
export const newKey = () => nextKey++;

/** Held for time rather than counted. */
export const isTimed = (block: Pick<Block, "category">) => block.category === "PLANK";

/** Neighbouring sets of the same exercise become one block. */
export function toBlocks(sets: Workout["sets"]): Block[] {
  const blocks: Block[] = [];
  for (const s of sets) {
    const last = blocks[blocks.length - 1];
    const row = { key: newKey(), reps: s.reps, weight: s.weight_kg, seconds: s.duration_s };
    if (last && last.exercise === s.exercise && last.category === s.category) last.sets.push(row);
    else {
      blocks.push({
        key: newKey(),
        category: s.category,
        exercise: s.exercise,
        label: s.label,
        sets: [row],
      });
    }
  }
  return blocks;
}

export function fromBlocks(blocks: Block[]): WorkoutInput["sets"] {
  return blocks.flatMap((b) =>
    b.sets.map((s) => ({
      category: b.category,
      exercise: b.exercise,
      reps: s.reps,
      weight_kg: s.weight,
      duration_s: s.seconds,
    })),
  );
}

/** A new exercise starts from what was lifted last time. */
export function blockFor(exercise: Exercise): Block {
  return {
    key: newKey(),
    category: exercise.category,
    exercise: exercise.exercise,
    label: exercise.label,
    sets: [
      {
        key: newKey(),
        reps: exercise.last_reps,
        weight: exercise.last_weight_kg,
        seconds: null,
      },
    ],
  };
}

export const addSet = (block: Block): Block => ({
  ...block,
  sets: [
    ...block.sets,
    { ...(block.sets[block.sets.length - 1] ?? { reps: null, weight: null, seconds: null }), key: newKey() },
  ],
});

/** Every set needs reps, or a time for a hold. */
export const isComplete = (blocks: Block[]) =>
  blocks.length > 0 && blocks.every((b) => b.sets.every((s) => (isTimed(b) ? s.seconds : s.reps)));

export const kilos = (kg: number) => `${kg.toLocaleString("en-GB")} kg`;

/** Counted sets with no weight: body weight, or one nobody filled in. They add nothing to a total. */
const unweighed = (sets: Workout["sets"]) => sets.filter((s) => s.reps && !s.weight_kg).length;

/** What's missing from a session's total volume, if anything. */
export function volumeNote(sets: Workout["sets"]): string | null {
  const without = unweighed(sets);
  if (!without) return null;
  if (without === sets.length) return "No weights entered";
  return without === 1 ? "1 set without a weight isn't counted" : `${without} sets without a weight aren't counted`;
}

/** All the weight moved so far, as the server will count it: weight × reps, twice for a pair of dumbbells. */
export function volumeOf(blocks: Block[], exercises: Pick<Exercise, "exercise" | "pair">[]): number {
  const pairs = new Set(exercises.filter((e) => e.pair).map((e) => e.exercise));
  return Math.round(blocks.reduce((sum, b) => sum + (pairs.has(b.exercise ?? "") ? 2 : 1) * b.sets.reduce((n, s) => n + (s.weight ?? 0) * (s.reps ?? 0), 0), 0));
}

/** "60 kg × 5", "12 reps" or "45 sec". */
export function describeSet(s: Workout["sets"][number]): string {
  const did = s.reps ? (s.weight_kg ? `× ${s.reps}` : `${s.reps} reps`) : s.duration_s ? `${Math.round(s.duration_s)} sec` : null;
  return [s.weight_kg ? `${s.weight_kg} kg` : null, did].filter(Boolean).join(s.reps ? " " : ", ") || "Not recorded";
}

/** "3 × 5 · 60 kg", or the range when the sets differ. */
export function summarise(sets: Workout["sets"]): string {
  const span = (values: (number | null)[]) => {
    const known = values.filter((v): v is number => v !== null && v > 0);
    if (!known.length) return null;
    const [low, high] = [Math.min(...known), Math.max(...known)];
    return low === high ? `${low}` : `${low}–${high}`;
  };
  const reps = span(sets.map((s) => s.reps));
  const weight = span(sets.map((s) => s.weight_kg));
  const count = reps ? `${sets.length} × ${reps}` : `${sets.length} ${sets.length === 1 ? "set" : "sets"}`;
  return weight ? `${count} · ${weight} kg` : count;
}

/** What went up in a best lift, as the figures to show for it. Null when it isn't one, or when no single figure says why. */
export function newBest(e: Pick<WorkoutDetail["exercises"][number], "best" | "last" | "record">): { from: string; to: string; said: string } | null {
  if (!e.record || !e.best || !e.last) return null;
  const read = (said: string) => /^(?:([\d.]+) kg × )?(\d+)( reps| sec)?$/.exec(said);
  const [now, last] = [read(e.best), read(e.last.best)];
  if (!now || !last || now[3] !== last[3] || Boolean(now[1]) !== Boolean(last[1])) return null;
  if (now[1] && now[1] !== last[1]) return Number(now[1]) > Number(last[1]) ? { from: last[1], to: now[1], said: `New best: ${now[1]} kg` } : null;
  if (Number(now[2]) <= Number(last[2])) return null;
  return { from: last[2], to: now[2], said: `New best: ${now[1] ? `${now[2]} reps at ${now[1]} kg` : e.best}` };
}
