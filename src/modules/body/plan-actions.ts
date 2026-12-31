"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { addDays } from "@/lib/days";
import { spendOn } from "@/lib/ai/spend";
import { runAction, type Result } from "@/lib/problems/action";
import { report } from "@/lib/problems/report";
import { vitals } from "@/lib/vitals/client";
import { planningSchema, watchSchema } from "@/lib/vitals/types";
import { todayFor } from "@/lib/profile/timezone";
import { PlanError, propose, type Proposal } from "@/modules/body/lib/plan/planner";
import { mondayOf, PLAN_DAYS } from "@/modules/body/lib/plan/rules";
import { changesSchema, day, goalsSchema, type Change, type Goals } from "@/modules/body/lib/plan/schema";
import * as store from "@/modules/body/lib/plan/store";

const run = <T,>(doing: string, work: (userId: string) => Promise<T>): Promise<Result<T>> =>
  runAction({ place: "Training plan", doing, known: (err) => (err instanceof PlanError ? err.message : null) }, work);

const refresh = () => {
  revalidatePath("/body", "layout");
  revalidatePath("/home");
};

const request = z.string().trim().min(2, "Say what you'd like to change.").max(2000, "That's a lot at once. Put your goals under Goals, and ask for one change here.");

/** Asks the AI to change the plan. It only suggests: nothing is saved until `putPlan`. `pending` is what it suggested last and still waits for an answer. */
export async function askForPlan(input: { text: string; pending?: Change[] } | { week: true }): Promise<Result<Proposal>> {
  return run("change the plan", async (userId) => {
    const text = "text" in input ? request.parse(input.text) : undefined;
    const pending = "text" in input && input.pending?.length ? changesSchema.parse(input.pending) : undefined;
    const planning = await vitals("/planning", { schema: planningSchema, timeoutMs: 30_000 });
    return spendOn("other", () => propose(userId, planning, { reason: "asked", text: text ?? FIRST_WEEK, pending }));
  });
}
const FIRST_WEEK = "Plan the days that are left this week, and all of next week.";

/** Saves changes they said yes to, or puts back what an earlier yes replaced. Answers with what to undo it with. */
export async function putPlan(input: Change[]): Promise<Result<Change[]>> {
  return run("save the plan", async (userId) => {
    const changes = changesSchema.parse(input);
    const today = await todayFor(userId);
    const end = addDays(mondayOf(today), PLAN_DAYS - 1);
    if (changes.some((c) => c.day < today || c.day > end)) throw new PlanError("Those days are over, or too far ahead. Ask again for the days to come.");
    const { before, gone } = await store.putChanges(userId, changes);
    takeOffWatch(userId, gone);
    refresh();
    return before;
  });
}

/** Garmin is slow, and whoever changed their plan needn't wait for it. */
function takeOffWatch(userId: string, ids: string[]) {
  if (!ids.length) return;
  after(async () => {
    for (const id of ids) {
      await vitals(`/garmin/workouts/${encodeURIComponent(id)}`, { method: "DELETE", schema: watchSchema, timeoutMs: 60_000 }).catch((err) =>
        report("Training plan: taking a workout off the watch", err, { userId }),
      );
    }
  });
}

/** Turns down the change that was suggested. */
export async function keepPlan(): Promise<Result<null>> {
  return run("keep your plan", async (userId) => {
    await store.dropSuggestion(userId);
    refresh();
    return null;
  });
}

export async function saveTrainingGoals(input: Goals): Promise<Result<null>> {
  return run("save your goals", async (userId) => {
    await store.saveGoals(userId, goalsSchema.parse(input));
    refresh();
    return null;
  });
}

/** Puts one session on their watch, in place of an earlier copy of it. */
export async function sendToWatch(input: string): Promise<Result<null>> {
  return run("send it to your watch", async (userId) => {
    const date = day.parse(input);
    const session = await store.sessionOn(userId, date);
    if (!session) throw new PlanError("That session isn't in your plan any more.");
    const { state, workout_id } = await vitals("/garmin/workouts", {
      method: "POST",
      schema: watchSchema,
      timeoutMs: 60_000,
      body: {
        date,
        name: session.title,
        minutes: session.minutes,
        exercises: session.exercises.map(({ category, exercise, sets, reps, seconds, weight_kg, rest_s }) => ({ category, exercise, sets, reps, seconds, weight_kg, rest_s })),
        ...(session.watchId && { replaces: session.watchId }),
      },
    });
    if (state === "not_connected") throw new PlanError("Garmin isn't connected. Connect it on Body, then try again.");
    if (state !== "sent" || !workout_id) throw new PlanError("Garmin didn't take it. Wait a few minutes, then try again.");
    await store.keepSent(userId, date, workout_id, session);
    refresh();
    return null;
  });
}
