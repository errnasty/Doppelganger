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
import { PlanError, propose } from "@/modules/body/lib/plan/planner";
import { mondayOf, PLAN_DAYS } from "@/modules/body/lib/plan/rules";
import { changesSchema, goalsSchema, type Change, type Goals } from "@/modules/body/lib/plan/schema";
import * as store from "@/modules/body/lib/plan/store";
import { WHOLE } from "@/modules/body/lib/plan/words";

const run = <T,>(doing: string, work: (userId: string) => Promise<T>): Promise<Result<T>> =>
  runAction({ place: "Training plan", doing, known: (err) => (err instanceof PlanError ? err.message : null) }, work);

const refresh = () => {
  revalidatePath("/body", "layout");
  revalidatePath("/home");
};

const request = z.string().trim().min(2, "Say what you'd like to change.").max(2000, "That's a lot at once. Put your goals under Goals, and ask for one change here.");

/** What the Plan screen shows of the conversation: its messages, and the suggestion that waits. */
export type Chat = { messages: store.Message[]; suggestion: store.Plan["suggestion"] };
const ask = z.union([z.object({ text: request }), z.object({ whole: z.enum(["week", "goals"]) })]);

/** Says something to the AI that writes the plan. It only suggests: nothing in the plan changes until `putPlan`. */
export async function askForPlan(input: { text: string } | { whole: keyof typeof WHOLE }): Promise<Result<Chat>> {
  return run("change the plan", async (userId) => {
    const asked = ask.parse(input);
    const planning = await vitals("/planning", { schema: planningSchema, timeoutMs: 30_000 });
    const found = await spendOn("other", () => propose(userId, planning, { reason: "asked", text: "text" in asked ? asked.text : WHOLE_PLAN, anyDay: "text" in asked }));
    // Kept here, so it's there after a look at another screen, or when this one closes before the answer is in.
    const week = await store.chatWeek(userId, planning.today);
    await store.keepTalk(userId, week, found, "text" in asked ? asked.text : WHOLE[asked.whole]);
    const [messages, { suggestion }] = await Promise.all([store.getChat(userId, week), store.getPlan(userId, planning.today)]);
    return { messages, suggestion };
  });
}
const WHOLE_PLAN = "Plan the days that are left this week, and all of next week.";

/** Saves changes they said yes to, or puts back what an earlier yes replaced. `how`: whether these are what was suggested on the Plan screen, or undo that. Answers with what to undo it with, and the days Garmin now has an earlier version of. */
export async function putPlan(input: Change[], how: "used" | "undone" | "other" = "other"): Promise<Result<{ before: Change[]; old: string[] }>> {
  return run("save the plan", async (userId) => {
    const changes = changesSchema.parse(input);
    const as = z.enum(["used", "undone", "other"]).parse(how);
    const today = await todayFor(userId);
    const end = addDays(mondayOf(today), PLAN_DAYS - 1);
    if (changes.some((c) => c.day < today || c.day > end)) throw new PlanError("Those days are over, or too far ahead. Ask again for the days to come.");
    const { before, gone, old } = await store.putChanges(userId, changes, as);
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

const note = z.string().min(1).max(400);
/** Takes out something that was noted from earlier weeks, or puts it back. */
export async function forgetPlanNote(input: string, back = false): Promise<Result<null>> {
  return run("forget that", async (userId) => {
    const which = note.parse(input);
    await (z.boolean().parse(back) ? store.rememberNote : store.forgetNote)(userId, which);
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
