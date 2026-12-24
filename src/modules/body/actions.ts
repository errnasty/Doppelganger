"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { refuseInSample } from "@/lib/auth";
import { runAction, type Result } from "@/lib/problems/action";
import { vitals } from "@/lib/vitals/client";
import {
  activityFetchSchema,
  bodySettingsSchema,
  garminConnectSchema,
  todaySyncSchema,
  uploadsDoneSchema,
  workoutSchema,
  workoutsSchema,
  type ActivityFetch,
  type TodaySync,
  type Workout,
} from "@/lib/vitals/types";
import { activityId } from "@/modules/body/activity-id";
import { makeHealthKey, removeHealthKey } from "@/modules/body/lib/apple/phone";

/** Runs one change to body data; Vitals knows the person from their own token. */
const run = <T,>(doing: string, work: () => Promise<T>): Promise<Result<T>> => runAction({ place: "Body", doing }, work);

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const workoutInput = z.object({
  date: day,
  name: z.string().max(120).nullable(),
  minutes: z.number().int().min(1).max(1440).nullable(),
  sets: z
    .array(
      z.object({
        category: z.string().max(64).nullable(),
        exercise: z.string().max(96).nullable(),
        reps: z.number().int().min(0).max(1000).nullable(),
        weight_kg: z.number().min(0).max(1000).nullable(),
        duration_s: z.number().min(0).max(86_400).nullable(),
      }),
    )
    .min(1)
    .max(200),
});
export type WorkoutInput = z.infer<typeof workoutInput>;

/** Creates a workout, or saves over an existing one when `id` is given. */
export async function saveWorkout(id: string | null, input: WorkoutInput): Promise<Result<Workout>> {
  return run("save the workout", async () => {
    const body = workoutInput.parse(input);
    const saved = await vitals(id ? `/gym/workouts/${z.string().uuid().parse(id)}` : "/gym/workouts", {
      method: id ? "PUT" : "POST",
      body,
      schema: workoutSchema,
    });
    revalidatePath("/body", "layout");
    return saved;
  });
}

export async function deleteWorkout(id: string): Promise<Result<null>> {
  return run("delete the workout", async () => {
    await vitals(`/gym/workouts/${z.string().uuid().parse(id)}`, {
      method: "DELETE",
      schema: z.null(),
    });
    revalidatePath("/body", "layout");
    return null;
  });
}

/** Undoes a delete, for a session that came from a watch. A typed one is saved again instead. */
export async function restoreWorkout(id: string): Promise<Result<null>> {
  return run("undo that", async () => {
    await vitals(`/gym/workouts/${z.string().uuid().parse(id)}/restore`, { method: "POST", schema: z.null() });
    revalidatePath("/body", "layout");
    return null;
  });
}

/**
 * Asks Garmin about today, then hands back the session it found that nobody has
 * saved yet. Garmin is slow, so this waits longer than anything else here.
 */
export async function checkGarminForToday(): Promise<
  Result<{ sync: TodaySync; draft: Workout | null }>
> {
  return run("check Garmin", async () => {
    const sync = await vitals("/sync/today", {
      method: "POST",
      schema: todaySyncSchema,
      timeoutMs: 60_000,
    });
    const { workouts } = await vitals("/gym/workouts?limit=5", { schema: workoutsSchema });
    const settings = await vitals("/body/settings", { schema: bodySettingsSchema });
    const today = new Date().toLocaleDateString("en-CA", { timeZone: settings.timezone });
    return {
      sync,
      draft: workouts.find((w) => w.from_garmin && !w.reviewed && w.date === today) ?? null,
    };
  });
}

/** Asks Garmin for the laps, route and heart rate of an activity that has only its summary. */
export async function completeActivity(id: string): Promise<Result<ActivityFetch>> {
  return run("get the rest from Garmin", () =>
    vitals(`/activities/${activityId.parse(id)}/fetch`, {
      method: "POST",
      schema: activityFetchSchema,
      timeoutMs: 60_000,
    }),
  );
}

/** Works out fitness, Stamina and the gym log once a batch of files is in. */
export async function finishUploads(): Promise<Result<null>> {
  return run("work out your fitness", async () => {
    await vitals("/uploads/finish", { method: "POST", schema: uploadsDoneSchema, timeoutMs: 120_000 });
    revalidatePath("/body", "layout");
    revalidatePath("/home");
    return null;
  });
}

/** The key for someone's iPhone. This is the one time it can be shown. */
export async function connectPhone(): Promise<Result<string>> {
  return runAction({ place: "Body", doing: "set up your iPhone" }, async (userId) => {
    await refuseInSample();
    const key = await makeHealthKey(userId);
    revalidatePath("/body/apple-health");
    return key;
  });
}

export async function disconnectPhone(): Promise<Result<null>> {
  return runAction({ place: "Body", doing: "disconnect your iPhone" }, async (userId) => {
    await removeHealthKey(userId);
    revalidatePath("/body/apple-health");
    return null;
  });
}

export async function deleteUpload(id: string): Promise<Result<null>> {
  return run("delete the activity", async () => {
    await vitals(`/uploads/${activityId.parse(id)}`, { method: "DELETE", schema: z.null(), timeoutMs: 60_000 });
    revalidatePath("/body", "layout");
    return null;
  });
}

const settingsInput = z
  .object({
    timezone: z.string().max(64),
    race_distance: z.enum(["5k", "10k", "half", "marathon"]).nullable(),
    race_target_s: z.number().int().nullable(),
    race_date: day.nullable(),
    bodyweight_kg: z.number().nullable(),
  })
  .partial();

export async function saveBodySettings(
  input: z.infer<typeof settingsInput>,
): Promise<Result<null>> {
  return run("save your Body settings", async () => {
    await vitals("/body/settings", {
      method: "PUT",
      body: settingsInput.parse(input),
      schema: bodySettingsSchema,
    });
    revalidatePath("/body", "layout");
    return null;
  });
}

/** The password goes straight to Vitals over HTTPS. It is never logged or kept here. */
export async function connectGarmin(
  email: string,
  password: string,
): Promise<Result<z.infer<typeof garminConnectSchema>>> {
  return run("connect Garmin", async () => {
    const result = await vitals("/garmin/connect", {
      method: "POST",
      body: { email: email.trim(), password },
      schema: garminConnectSchema,
      timeoutMs: 60_000,
    });
    if (result.status === "connected") revalidatePath("/body", "layout");
    return result;
  });
}

export async function submitGarminCode(
  code: string,
): Promise<Result<z.infer<typeof garminConnectSchema>>> {
  return run("connect Garmin", async () => {
    const result = await vitals("/garmin/connect/mfa", {
      method: "POST",
      body: { code: code.trim() },
      schema: garminConnectSchema,
      timeoutMs: 60_000,
    });
    revalidatePath("/body", "layout");
    return result;
  });
}
