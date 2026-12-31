"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { runAction, type Result } from "@/lib/problems/action";
import { setCountTabs } from "./store";

/** Whether the tabs someone opens count in the totals the owner sees. */
export async function saveCountTabs(on: boolean): Promise<Result<boolean>> {
  const { user } = await requireUser();
  return runAction({ place: "Settings: tab totals", doing: "save this" }, async () => {
    const wanted = z.boolean().parse(on);
    await setCountTabs(user.id, wanted);
    revalidatePath("/settings");
    return wanted;
  });
}
