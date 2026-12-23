"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { runAction, type Result } from "@/lib/problems/action";
import { SAMPLE_COOKIE } from "@/lib/sample/account";
import { FRESH_START } from "@/lib/start/state";
import { changeStart } from "@/lib/start/store";
import { setUp, type SkillInput } from "@/modules/home";
import { endSample, makeSample } from "./sample";

const PLACE = "Getting started";
/** Long enough to come back to after a few days, and gone by itself after that. */
const SAMPLE_DAYS = 14;

/** Opens an account full of made-up data in this browser. Theirs isn't touched. */
export async function openSample(): Promise<Result> {
  return runAction({ place: PLACE, doing: "open the sample data" }, async (userId) => {
    // Already inside: nothing to make.
    if ((await requireUser()).sampleOf) return null;
    const id = await makeSample(userId);
    (await cookies()).set(SAMPLE_COOKIE, id, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SAMPLE_DAYS * 86_400,
    });
    return null;
  });
}

export async function closeSample(): Promise<Result> {
  return runAction({ place: PLACE, doing: "close the sample data" }, async () => {
    const { sampleOf } = await requireUser();
    if (sampleOf) await endSample(sampleOf);
    (await cookies()).delete(SAMPLE_COOKIE);
    return null;
  });
}

/** Ends the welcome and starts the guide. Skipping sends no name and no skills. */
export async function finishWelcome(input: { name: string; skills: SkillInput[] }): Promise<Result> {
  return runAction({ place: PLACE, doing: "set up your Home" }, async (userId) => {
    await setUp(userId, input);
    await changeStart(userId, (s) => ({ ...s, on: true }));
    revalidatePath("/", "layout");
    return null;
  });
}

/** Puts the guide and its hints away until they are asked for again. */
export async function hideGuide(): Promise<Result> {
  return runAction({ place: PLACE, doing: "put the guide away" }, async (userId) => {
    await changeStart(userId, (s) => ({ ...s, on: false }));
    revalidatePath("/", "layout");
    return null;
  });
}

/** From the top: every hint back, and nothing ticked but what their data shows. */
export async function restartGuide(): Promise<Result> {
  return runAction({ place: PLACE, doing: "start the guide again" }, async (userId) => {
    await changeStart(userId, () => FRESH_START);
    revalidatePath("/", "layout");
    return null;
  });
}
