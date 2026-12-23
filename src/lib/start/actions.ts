"use server";

import { revalidatePath } from "next/cache";
import { runAction, type Result } from "@/lib/problems/action";
import { isHint, isTick } from "./state";
import { changeStart } from "./store";

const run = (doing: string, work: (userId: string) => Promise<void>): Promise<Result> =>
  runAction({ place: "Getting started", doing }, async (userId) => {
    await work(userId);
    return null;
  });

/** Ticks a step that only the browser can see happen. */
export async function tickStep(id: string): Promise<Result> {
  return run("tick that off", async (userId) => {
    if (!isTick(id)) return;
    await changeStart(userId, (s) => (s.done.includes(id) ? s : { ...s, done: [...s.done, id] }));
    revalidatePath("/home");
  });
}

export async function closeHint(id: string): Promise<Result> {
  return run("close the hint", async (userId) => {
    if (isHint(id)) await changeStart(userId, (s) => (s.hints.includes(id) ? s : { ...s, hints: [...s.hints, id] }));
  });
}
