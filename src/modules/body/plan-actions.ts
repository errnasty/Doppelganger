"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { addDays } from "@/lib/days";
import { spendOn } from "@/lib/ai/spend";
import { runAction, type Result } from "@/lib/problems/action";
import { vitals } from "@/lib/vitals/client";
import { planningSchema } from "@/lib/vitals/types";
import { todayFor } from "@/lib/profile/timezone";
import { takeOffGarminLater } from "@/modules/body/lib/plan/garmin";
import { PlanError, propose, type Proposal } from "@/modules/body/lib/plan/planner";
import { mondayOf, PLAN_DAYS } from "@/modules/body/lib/plan/rules";
import { changesSchema, goalsSchema, type Change, type Goals } from "@/modules/body/lib/plan/schema";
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
    const found = await spendOn("other", () => propose(userId, planning, { reason: "asked", text: text ?? FIRST_WEEK, pending, anyDay: Boolean(text) }));
    // Still there after a look at another screen, or when this one closes before the answer is in.
    if (found.changes.length) await store.suggestLater(userId, found);
    return found;
  });
}
const FIRST_WEEK = "Plan the days that are left this week, and all of next week.";

/** Saves changes they said yes to, or puts back what an earlier yes replaced. Answers with what to undo it with, and the days Garmin now has an earlier version of. */
export async function putPlan(input: Change[]): Promise<Result<{ before: Change[]; old: string[] }>> {
  return run("save the plan", async (userId) => {
    const changes = changesSchema.parse(input);
    const today = await todayFor(userId);
    const end = addDays(mondayOf(today), PLAN_DAYS - 1);
    if (changes.some((c) => c.day < today || c.day > end)) throw new PlanError("Those days are over, or too far ahead. Ask again for the days to come.");
    const { before, gone, old } = await store.putChanges(userId, changes);
    takeOffGarminLater(userId, gone);
    refresh();
    return { before, old };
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
