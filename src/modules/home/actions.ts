"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { refuseInSample } from "@/lib/auth";
import { isDay } from "@/lib/days";
import { runAction, type Result } from "@/lib/problems/action";
import { todayFor } from "@/lib/profile/timezone";
import { listTags } from "@/modules/mind";
import { DAILY_CAP } from "@/modules/home/lib/detect";
import { isPushEndpoint } from "@/modules/home/lib/reminder";
import { skillInput, type SkillInput } from "@/modules/home/lib/skill-input";
import { countHours } from "@/modules/home/lib/sync";
import { ageIn, isAdultAge } from "@/modules/home/lib/world/person";
import { TOP_PLACE } from "@/modules/home/lib/world/ranks";
import * as store from "@/modules/home/store";

/** Runs one change for the signed-in person, and refreshes Home when it's done. */
const run = <T,>(doing: string, work: (userId: string) => Promise<T>): Promise<Result<T>> =>
  runAction({ place: "Home", doing, known: (err) => (err instanceof store.HomeError ? err.message : null) }, async (userId) => {
    const data = await work(userId);
    revalidatePath("/home", "layout");
    return data;
  });

const id = z.string().uuid("That skill no longer exists.");

const tagIdsOf = async (userId: string) => (await listTags(userId)).map((t) => t.id);

export async function saveSkill(skillId: string | null, input: SkillInput): Promise<Result<string>> {
  return run("save the skill", async (userId) => {
    const saved = await store.saveSkill(userId, skillId && id.parse(skillId), skillInput.parse(input), await tagIdsOf(userId));
    await countHours(userId);
    return saved;
  });
}

export async function stopSkill(skillId: string): Promise<Result> {
  return run("stop the skill", async (userId) => {
    await store.archiveSkill(userId, id.parse(skillId));
    return null;
  });
}

export async function resumeSkill(skillId: string): Promise<Result> {
  return run("resume the skill", async (userId) => {
    await store.resumeSkill(userId, id.parse(skillId));
    await countHours(userId);
    return null;
  });
}

export async function hideSetupList(): Promise<Result> {
  return run("hide the list", async (userId) => {
    await store.saveSettings(userId, { setupListHidden: true });
    return null;
  });
}

/** Whether money amounts are shown on Home. Nothing is reloaded: the screen has them already. */
export async function saveShowAmounts(shown: boolean): Promise<Result> {
  return runAction({ place: "Home", doing: "remember that" }, async (userId) => {
    await store.saveSettings(userId, { showAmounts: z.boolean().parse(shown) });
    return null;
  });
}

const person = z.object({
  birthYear: z
    .number({ error: "Add the year you were born." })
    .int()
    .refine((year) => isAdultAge(ageIn(year)), "The studies only cover people from 16 to 110."),
  sex: z.enum(["male", "female"], { error: "Choose one, so there is something to compare with." }),
});

/** Who the world rank compares someone with. Another group may rank them lower, which isn't losing a rank. */
export async function savePerson(input: z.input<typeof person>): Promise<Result> {
  return run("save that", async (userId) => {
    await store.saveSettings(userId, { ...person.parse(input), rankSeen: null });
    return null;
  });
}

/** Nothing is reloaded: the rank-up is still playing. */
export async function seeRank(place: number): Promise<Result> {
  return runAction({ place: "World rank", doing: "remember that" }, async (userId) => {
    await store.seeRank(userId, z.number().int().min(0).max(TOP_PLACE).parse(place));
    return null;
  });
}

const edits = z.array(z.object({ skillId: id, minutes: z.number().int().min(0).max(DAILY_CAP, "8 hours a day is the most a skill can earn.") }));

export async function confirmDay(day: string, changed: { skillId: string; minutes: number }[]): Promise<Result> {
  return run("confirm the day", async (userId) => {
    if (!isDay(day)) throw new store.HomeError("That isn't a day.");
    const today = await todayFor(userId);
    await store.confirmDay(userId, day, today, new Map(edits.parse(changed).map((e) => [e.skillId, e.minutes])));
    await store.recordLevels(userId, today);
    return null;
  });
}

export async function seeLevels(): Promise<Result> {
  return run("mark the level as seen", async (userId) => {
    await store.markLevelsSeen(userId);
    return null;
  });
}

const device = z.object({
  endpoint: z.string().max(2000).refine(isPushEndpoint, "This browser's notifications aren't supported."),
  p256dh: z.string().min(1).max(200),
  auth: z.string().min(1).max(100),
});

/** Sets or clears the reminder time, and remembers this device when it was allowed. */
const minuteOfDay = z.number().int().min(0).max(1439).nullable();
const choices = z
  .object({ reminderMinutes: minuteOfDay, morningMinutes: minuteOfDay, trainingResult: z.boolean(), weekMessage: z.boolean() })
  .partial()
  .strict();

/** Which messages this person gets, and the device to send them to when it's new. */
export async function saveMessages(change: z.input<typeof choices>, on: z.input<typeof device> | null): Promise<Result> {
  return run("save that", async (userId) => {
    const wanted = choices.parse(change);
    // Otherwise the phone would go with the sample when it is deleted.
    if (on) await refuseInSample();
    if (on) await store.addDevice(userId, device.parse(on));
    if (Object.keys(wanted).length) await store.saveSettings(userId, wanted);
    return null;
  });
}
