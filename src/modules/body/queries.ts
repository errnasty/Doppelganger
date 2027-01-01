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
  planningSchema,
  statDetailSchema,
  statsSchema,
  todaySchema,
  trainedSchema,
  raceSchema,
  trainingPlanSchema,
  trendsSchema,
  uploadsHeldSchema,
  type Activity,
  type TrainingPlan,
  type Workout,
  workoutDetailSchema,
  workoutsSchema,
} from "@/lib/vitals/types";
import { addDays, daysBetween, mondayOf } from "@/lib/days";
import { todayFor } from "@/lib/profile/timezone";
import { getTimezone } from "@/lib/profile/timezone";
import { activityId } from "@/modules/body/activity-id";
import { kindOf, type Kind } from "@/modules/body/lib/activity-kind";
import { phoneLink } from "@/modules/body/lib/apple/phone";
import { awardName, points } from "@/modules/body/lib/plan/ippt";
import { layOut } from "@/modules/body/lib/plan/rules";
import { chatWeek, earlierTalk, getChat, getGoals, getPlan, hasEarlier, sessionOn } from "@/modules/body/lib/plan/store";
import { isTimed } from "@/modules/body/sets";

/** Everything here reads the signed-in user's own data; Vitals checks the token. */

/** For what a screen can do without: null instead of an error, which goes to Settings > Problems. */
const orWithout = <T>(what: string, asked: Promise<T>): Promise<T | null> =>
  asked.catch(async (err) => {
    if (err instanceof WakingError) return null;
    const { user } = await requireUser();
    report(`Body: ${what}`, err, { userId: user.id });
    return null;
  });

/** The plan for today and tomorrow, as Body's first screen shows it. */
async function loadAhead(garmin: TrainingPlan, activities: Activity[]) {
  const { user } = await requireUser();
  const { today, workouts } = garmin;
  const { sessions, sent, suggestion } = await getPlan(user.id, today);
  const done = activities.map((a) => ({ date: a.date, kind: DONE_AS[kindOf(a.type)] ?? "other", name: a.name, minutes: null, distance_km: null, parts: [], workout_id: null, activity_id: a.id }));
  const days = layOut({ today, garmin: workouts, done, sessions, sent });
  return { today, days: days.filter((d) => d.day === today || d.day === addDays(today, 1)), waiting: suggestion !== null };
}
const DONE_AS: Partial<Record<Kind, string>> = { run: "run", lift: "gym" };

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
  const ahead = plan && (await orWithout("reading the plan", loadAhead(plan, activities.activities)));
  return { garmin, today, stats, activities: activities.activities, settings, plan: ahead, trained, race, late: vitalsWasLate() };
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

/** The plan's two weeks, what they train for and what their body is used to. */
export async function loadPlan() {
  const { user } = await requireUser();
  const [planning, watch] = await Promise.all([
    vitals("/planning", { schema: planningSchema, patient: false }),
    vitals("/garmin/status", { schema: garminStatusSchema, patient: false }),
  ]);
  const { today, garmin, done, load, race } = planning;
  const [{ goals, saved, sessions, sent, suggestion }, week] = await Promise.all([getPlan(user.id, today), chatWeek(user.id, today)]);
  const [messages, earlier] = await Promise.all([getChat(user.id, week), hasEarlier(user.id, week)]);
  const { ipptTarget: target, ipptAge: age, pushUps, sitUps, runS } = goals;
  const known = age !== null && pushUps !== null && sitUps !== null && runS !== null;
  return {
    today,
    days: layOut({ today, garmin, done, sessions, sent }),
    load,
    hasWatch: watch.connected,
    goals: {
      saved,
      race: race && (race.days_left ?? 0) >= 0 ? race : null,
      ippt: target ? { name: awardName(target), target, days_left: goals.ipptDate ? daysBetween(today, goals.ipptDate) : null, now: known ? points({ age, pushUps, sitUps, runS }).total : null } : null,
    },
    chat: { messages, suggestion, earlier, next: week > mondayOf(today) },
    late: vitalsWasLate(),
  };
}
export type PlanPage = Awaited<ReturnType<typeof loadPlan>>;

/** What was said about the plan before this week, and what was noted from it. */
export async function loadPlanChats() {
  const { user } = await requireUser();
  const today = await todayFor(user.id);
  const [{ remembered }, weeks] = await Promise.all([getGoals(user.id), earlierTalk(user.id, await chatWeek(user.id, today))]);
  return { today, remembered, weeks };
}

export async function loadGoals() {
  const { user } = await requireUser();
  const [{ goals }, settings] = await Promise.all([getGoals(user.id), vitals("/body/settings", { schema: bodySettingsSchema })]);
  return { goals, settings };
}

/** One of the plan's sessions as sets to log. Null when there's none that day, or it's a run. */
export async function loadPlannedSets(day: string): Promise<{ sets: Workout["sets"]; rests: Record<string, number> } | null> {
  const { user } = await requireUser();
  const session = await sessionOn(user.id, day);
  if (!session?.exercises.length) return null;
  const sets = session.exercises.flatMap((e) =>
    // One done for time is still logged by how many, except where only the time counts.
    Array.from({ length: e.sets }, () => ({ category: e.category, exercise: e.exercise, label: e.label, part: e.part, reps: e.reps, weight_kg: e.weight_kg, duration_s: isTimed(e) ? e.seconds : null })),
  );
  return { sets, rests: Object.fromEntries(session.exercises.map((e) => [e.exercise, e.rest_s])) };
}

/** What a new workout needs: the exercises, and whether there's a watch to ask about today. */
export async function loadNewWorkout() {
  const [exercises, garmin, { workouts }] = await Promise.all([
    loadExercises(),
    vitals("/garmin/status", { schema: garminStatusSchema }),
    vitals("/gym/workouts?limit=20", { schema: workoutsSchema }),
  ]);
  return { exercises, hasWatch: garmin.connected, logged: workouts.map(({ id, date, name }) => ({ id, date, name })) };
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
