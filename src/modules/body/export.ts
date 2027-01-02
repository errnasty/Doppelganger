import "server-only";
import { addDays } from "@/lib/days";
import { rowsOf, type ExportParts } from "@/lib/export/rows";
import { vitals } from "@/lib/vitals/client";
import { bodySettingsSchema, worldSchema, type Activity, type Workout } from "@/lib/vitals/types";
import { trainingGoals, trainingMessages, trainingSessions } from "./db/schema";
import { loadActivities, loadTrends, loadWorkouts } from "./queries";

/** The most Vitals gives at once. */
const TREND_DAYS = 365;
/** Enough for decades, and an end if a page ever repeats. */
const PAGES = 500;

async function everyActivity(): Promise<Activity[]> {
  const all: Activity[] = [];
  for (let page = 0; page < PAGES; page++) {
    const { activities, more } = await loadActivities({ before: all.at(-1)?.started_at });
    all.push(...activities);
    if (!more || !activities.length) break;
  }
  return all;
}

async function everyWorkout(): Promise<Workout[]> {
  const all = new Map<string, Workout>();
  let before: string | undefined;
  for (let page = 0; page < PAGES; page++) {
    const { workouts, more } = await loadWorkouts(before);
    const seen = all.size;
    for (const w of workouts) all.set(w.id, w);
    if (!more || all.size === seen) break;
    // Pages end between days, so the last day is asked for again in full.
    before = addDays(workouts.at(-1)!.date, 1);
  }
  return [...all.values()];
}

/** Body's part of the signed-in person's own copy of their data. Vitals knows who asks from their sign-in. */
export const exportBody = (userId: string): ExportParts => ({
  settings: () => vitals("/body/settings", { schema: bodySettingsSchema }),
  figures: () => vitals("/world", { schema: worldSchema }),
  dailyFigures: () => loadTrends(TREND_DAYS),
  activities: everyActivity,
  gymSessions: everyWorkout,
  trainingGoals: rowsOf(trainingGoals, userId),
  trainingPlan: rowsOf(trainingSessions, userId),
  trainingChats: rowsOf(trainingMessages, userId),
});
