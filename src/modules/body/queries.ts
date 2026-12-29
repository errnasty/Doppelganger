import "server-only";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { report } from "@/lib/problems/report";
import { vitals, VitalsError, vitalsWasLate } from "@/lib/vitals/client";
import { WakingError } from "@/lib/vitals/memory";
import {
  activitiesSchema,
  activityDetailSchema,
  activityLogSchema,
  bodySettingsSchema,
  exerciseSchema,
  garminStatusSchema,
  nextSessionSchema,
  statDetailSchema,
  statsSchema,
  todaySchema,
  trainedSchema,
  raceSchema,
  trainingPlanSchema,
  trendsSchema,
  uploadsHeldSchema,
  workoutDetailSchema,
  workoutsSchema,
} from "@/lib/vitals/types";
import { getTimezone } from "@/lib/profile/timezone";
import { activityId } from "@/modules/body/activity-id";
import { phoneLink } from "@/modules/body/lib/apple/phone";

/** Everything here reads the signed-in user's own data; Vitals checks the token. */

/** For what a screen can do without: null instead of an error, which goes to Settings > Problems. */
const orWithout = <T>(what: string, asked: Promise<T>): Promise<T | null> =>
  asked.catch(async (err) => {
    if (err instanceof WakingError) return null;
    const { user } = await requireUser();
    report(`Body: ${what}`, err, { userId: user.id });
    return null;
  });

/** Opens with the last answers while the server wakes, or says that it's waking. */
export async function loadToday() {
  const [garmin, today, stats, activities, settings, plan, trained, race] = await Promise.all([
    vitals("/garmin/status", { schema: garminStatusSchema, patient: false }),
    vitals("/today", { schema: todaySchema, patient: false }),
    vitals("/stats", { schema: statsSchema, patient: false }),
    vitals("/activities", { schema: activitiesSchema, patient: false }),
    vitals("/body/settings", { schema: bodySettingsSchema, patient: false }),
    orWithout("reading the training plan", vitals("/training-plan", { schema: trainingPlanSchema, patient: false })),
    orWithout("counting your sets", vitals("/gym/trained", { schema: trainedSchema, patient: false })),
    orWithout("reading the race ahead", vitals("/race", { schema: raceSchema, patient: false })),
  ]);
  return { garmin, today, stats, activities: activities.activities, settings, plan, trained, race, late: vitalsWasLate() };
}

export async function loadUploads() {
  const [garmin, { starts }, settings] = await Promise.all([
    vitals("/garmin/status", { schema: garminStatusSchema }),
    vitals("/uploads", { schema: uploadsHeldSchema }),
    vitals("/body/settings", { schema: bodySettingsSchema }),
  ]);
  return { garmin, held: starts, settings };
}

/** For Apple Health's own screen: what it says about the phone, and which workouts are here already. */
export async function loadAppleHealth() {
  const { user } = await requireUser();
  const [garmin, { starts }, link, timezone] = await Promise.all([
    vitals("/garmin/status", { schema: garminStatusSchema }),
    vitals("/uploads", { schema: uploadsHeldSchema }),
    phoneLink(user.id),
    getTimezone(user.id),
  ]);
  return { hasGarmin: !garmin.needs_login, held: starts, link, timezone };
}

export const loadStat = (name: "strength" | "stamina") =>
  Promise.all([
    vitals(`/stats/${name}`, { schema: statDetailSchema }),
    vitals("/body/settings", { schema: bodySettingsSchema }),
  ]);

export const loadTrends = (days: number) => vitals(`/trends?days=${days}`, { schema: trendsSchema });

export const loadBodySettings = () => vitals("/body/settings", { schema: bodySettingsSchema });

export const loadWorkouts = (before?: string) =>
  vitals(`/gym/workouts?limit=20${before ? `&before=${encodeURIComponent(before)}` : ""}`, {
    schema: workoutsSchema,
  });

/** What to do at the gym next. Null without a routine to go by. */
export const loadNextSession = () => orWithout("reading the next gym session", vitals("/gym/next", { schema: nextSessionSchema }));

/** Every kind of activity, newest first. `before` is when the last one shown started. */
export function loadActivities({ type, before }: { type?: string; before?: string }) {
  const query = new URLSearchParams({ limit: "50", ...(type && { type }), ...(before && { before }) });
  return vitals(`/activities/log?${query}`, { schema: activityLogSchema });
}

/** Null when it doesn't exist or belongs to someone else. */
async function orNull<T>(asked: Promise<T>): Promise<T | null> {
  try {
    return await asked;
  } catch (err) {
    if (err instanceof VitalsError && err.status === 404) return null;
    throw err;
  }
}

export const loadWorkout = async (id: string) =>
  z.string().uuid().safeParse(id).success
    ? orNull(vitals(`/gym/workouts/${id}`, { schema: workoutDetailSchema }))
    : null;

export const loadActivity = async (id: string) =>
  activityId.safeParse(id).success ? orNull(vitals(`/activities/${id}`, { schema: activityDetailSchema })) : null;

/** A gym session and the watch's recording of it, from either one's address. */
export async function loadSession(from: { workout: string } | { activity: string }) {
  if ("workout" in from) {
    const workout = await loadWorkout(from.workout);
    return { workout, activity: workout?.activity_id ? await loadActivity(workout.activity_id) : null };
  }
  const activity = await loadActivity(from.activity);
  return { activity, workout: activity?.workout_id ? await loadWorkout(activity.workout_id) : null };
}

export const loadExercises = () => vitals("/gym/exercises", { schema: z.array(exerciseSchema) });

/** What a new workout needs: the exercises, and whether there's a watch to ask about today. */
export async function loadNewWorkout() {
  const [exercises, garmin] = await Promise.all([loadExercises(), vitals("/garmin/status", { schema: garminStatusSchema })]);
  return { exercises, hasWatch: garmin.connected };
}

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
