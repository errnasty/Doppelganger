import "server-only";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { report } from "@/lib/problems/report";
import { vitals, VitalsError } from "@/lib/vitals/client";
import {
  activitiesSchema,
  activityLogSchema,
  bodySettingsSchema,
  exerciseSchema,
  garminStatusSchema,
  statDetailSchema,
  statsSchema,
  todaySchema,
  trendsSchema,
  workoutSchema,
  workoutsSchema,
} from "@/lib/vitals/types";

/** Everything here reads the signed-in user's own data; Vitals checks the token. */

export async function loadToday() {
  const [garmin, today, stats, activities, settings] = await Promise.all([
    vitals("/garmin/status", { schema: garminStatusSchema }),
    vitals("/today", { schema: todaySchema }),
    vitals("/stats", { schema: statsSchema }),
    vitals("/activities", { schema: activitiesSchema }),
    vitals("/body/settings", { schema: bodySettingsSchema }),
  ]);
  return { garmin, today, stats, activities: activities.activities, settings };
}

export const loadStat = (name: "strength" | "stamina") =>
  Promise.all([
    vitals(`/stats/${name}`, { schema: statDetailSchema }),
    vitals("/body/settings", { schema: bodySettingsSchema }),
  ]);

export const loadTrends = (days: number) => vitals(`/trends?days=${days}`, { schema: trendsSchema });

export const loadWorkouts = (before?: string) =>
  vitals(`/gym/workouts?limit=20${before ? `&before=${encodeURIComponent(before)}` : ""}`, {
    schema: workoutsSchema,
  });

/** Every kind of activity, newest first. `before` is when the last one shown started. */
export function loadActivities({ type, before }: { type?: string; before?: string }) {
  const query = new URLSearchParams({ limit: "50", ...(type && { type }), ...(before && { before }) });
  return vitals(`/activities/log?${query}`, { schema: activityLogSchema });
}

/** One workout, or null when it doesn't exist or belongs to someone else. */
export async function loadWorkout(id: string) {
  if (!z.string().uuid().safeParse(id).success) return null;
  try {
    return await vitals(`/gym/workouts/${id}`, { schema: workoutSchema });
  } catch (err) {
    if (err instanceof VitalsError && err.status === 404) return null;
    throw err;
  }
}

export const loadExercises = () => vitals("/gym/exercises", { schema: z.array(exerciseSchema) });

/** Runs a loader and hands back the reason when Vitals couldn't answer. */
export async function attempt<T>(
  load: () => Promise<T>,
): Promise<{ data: T; error: null } | { data: null; error: string }> {
  try {
    return { data: await load(), error: null };
  } catch (err) {
    if (!(err instanceof VitalsError)) throw err;
    if (!err.isFault) return { data: null, error: err.message };
    const { user } = await requireUser();
    const code = report("Body", err, { userId: user.id, message: err.message });
    return { data: null, error: `${err.message} Reference ${code}.` };
  }
}
