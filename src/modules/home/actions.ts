"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { LATEST_CHANGELOG_ID } from "@/data/changelog";
import { isDay } from "@/lib/days";
import { updateDisplayNameAction } from "@/lib/profile/actions";
import { runAction, type Result } from "@/lib/problems/action";
import { todayFor } from "@/lib/profile/timezone";
import { updateUserSettingsAction } from "@/lib/settings/actions";
import { listTags } from "@/modules/mind";
import { isActivity } from "@/modules/home/lib/activities";
import { DAILY_CAP } from "@/modules/home/lib/detect";
import { isPushEndpoint } from "@/modules/home/lib/reminder";
import { countHours } from "@/modules/home/lib/sync";
import * as store from "@/modules/home/store";

/** Runs one change for the signed-in person, and refreshes Home when it's done. */
const run = <T,>(doing: string, work: (userId: string) => Promise<T>): Promise<Result<T>> =>
  runAction({ place: "Home", doing, known: (err) => (err instanceof store.HomeError ? err.message : null) }, async (userId) => {
    const data = await work(userId);
    revalidatePath("/home", "layout");
    return data;
  });

const skillInput = z.object({
  name: z.string().trim().min(1, "Give the skill a name.").max(40, "Keep the name under 40 characters."),
  sources: z.object({
    activities: z.array(z.string().refine(isActivity, "That activity isn't known.")).max(20),
    tagIds: z.array(z.string().uuid()).max(50),
  }),
});
export type SkillInput = z.input<typeof skillInput>;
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

/** Ends the first run. Skipping sends no name and no skills. */
export async function finishSetup(input: { name: string; skills: SkillInput[] }): Promise<Result> {
  return run("finish setting up", async (userId) => {
    const { name, skills } = z
      .object({ name: z.string().max(60), skills: z.array(skillInput).max(store.MAX_SKILLS) })
      .parse(input);
    if (name.trim()) await updateDisplayNameAction(name);
    const have = new Set((await store.listSkills(userId)).map((s) => s.name.toLowerCase()));
    const tags = await tagIdsOf(userId);
    // Already there after a half-finished try: leave it as it is.
    for (const s of skills) if (!have.has(s.name.toLowerCase())) await store.saveSkill(userId, null, s, tags);
    await store.saveSettings(userId, { setUpAt: new Date() });
    // Nothing in "What's new" is news to someone who has only just arrived.
    await updateUserSettingsAction({ onboardingDone: true, lastSeenChangelog: LATEST_CHANGELOG_ID ?? undefined });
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
export async function saveReminder(minutes: number | null, on: z.input<typeof device> | null): Promise<Result> {
  return run("save the reminder", async (userId) => {
    const reminderMinutes = z.number().int().min(0).max(1439).nullable().parse(minutes);
    if (on) await store.addDevice(userId, device.parse(on));
    await store.saveSettings(userId, { reminderMinutes });
    return null;
  });
}
