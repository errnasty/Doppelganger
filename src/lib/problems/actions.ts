"use server";

import { revalidatePath } from "next/cache";
import { runAction, type Result } from "./action";
import { clearProblems } from "./store";

export async function clearProblemsAction(): Promise<Result> {
  return runAction({ place: "Settings", doing: "clear the list" }, async (userId) => {
    await clearProblems(userId);
    revalidatePath("/settings/problems");
    return null;
  });
}
