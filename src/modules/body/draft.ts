import type { Workout } from "@/lib/vitals/types";
import { newKey, type Block } from "./sets";

/**
 * The workout being logged, kept in this browser until it is saved, so that
 * changing tab or closing the app between sets loses nothing. One per person,
 * and only for the day it was started.
 */
export type WorkoutDraft = { day: string; source: Workout | null; blocks: Block[]; date: string; minutes: number | null };

const at = (userId: string) => `workout-draft:${userId}`;

export function keepDraft(userId: string, draft: WorkoutDraft) {
  try {
    localStorage.setItem(at(userId), JSON.stringify(draft));
  } catch {
    // Storage is full or switched off: the workout still saves as usual.
  }
}

export function dropDraft(userId: string) {
  try {
    localStorage.removeItem(at(userId));
  } catch {
    // Nothing was kept.
  }
}

/** Today's unfinished workout. Its rows get new keys, because old ones could match rows made since. */
export function readDraft(userId: string, today: string): WorkoutDraft | null {
  try {
    const draft = JSON.parse(localStorage.getItem(at(userId)) ?? "null") as WorkoutDraft | null;
    if (!draft || draft.day !== today || !draft.blocks.length) return null;
    return {
      ...draft,
      blocks: draft.blocks.map((b) => ({ ...b, key: newKey(), sets: b.sets.map((s) => ({ ...s, key: newKey() })) })),
    };
  } catch {
    return null;
  }
}
