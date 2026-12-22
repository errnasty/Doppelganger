import type { Exercise, Workout } from "@/lib/vitals/types";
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
