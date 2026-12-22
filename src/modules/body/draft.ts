import type { Workout } from "@/lib/vitals/types";
import { keepDraft, readDraft } from "@/lib/ui/drafts";
import { newKey, type Block } from "./sets";

/** The workout being logged, until it is saved. Only for the day it was started. */
export type WorkoutDraft = { day: string; source: Workout | null; blocks: Block[]; date: string; minutes: number | null };

export const WORKOUT = "workout";

export const keepWorkout = (draft: WorkoutDraft) => keepDraft(WORKOUT, draft);

/** Today's unfinished workout. Its rows get new keys, because old ones could match rows made since. */
export function readWorkout(today: string): WorkoutDraft | null {
  const draft = readDraft<WorkoutDraft>(WORKOUT);
  if (!draft || draft.day !== today || !draft.blocks?.length) return null;
  return {
    ...draft,
    blocks: draft.blocks.map((b) => ({ ...b, key: newKey(), sets: b.sets.map((s) => ({ ...s, key: newKey() })) })),
  };
}
