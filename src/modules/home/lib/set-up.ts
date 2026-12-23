import "server-only";
import { z } from "zod";
import { LATEST_CHANGELOG_ID } from "@/data/changelog";
import { updateDisplayNameAction } from "@/lib/profile/actions";
import { updateUserSettingsAction } from "@/lib/settings/actions";
import { listTags } from "@/modules/mind";
import * as store from "@/modules/home/store";
import { skillInput, type SkillInput } from "./skill-input";
import { countHours } from "./sync";

/** Ends the welcome for the signed-in person. Skipping it sends no name and no skills. */
export async function setUp(userId: string, input: { name: string; skills: SkillInput[] }) {
  const { name, skills } = z
    .object({ name: z.string().max(60), skills: z.array(skillInput).max(store.MAX_SKILLS) })
    .parse(input);
  if (name.trim()) await updateDisplayNameAction(name);
  const have = new Set((await store.listSkills(userId)).map((s) => s.name.toLowerCase()));
  const tags = await listTags(userId);
  const ids = tags.map((t) => t.id);
  // A skill called like one of their tags counts what they read under it.
  const linked = (s: SkillInput): SkillInput => {
    const tag = tags.find((t) => t.name.toLowerCase() === s.name.toLowerCase());
    return tag && !s.sources.tagIds.length ? { ...s, sources: { ...s.sources, tagIds: [tag.id] } } : s;
  };
  // Already there after a half-finished try: leave it as it is.
  for (const s of skills) if (!have.has(s.name.toLowerCase())) await store.saveSkill(userId, null, linked(s), ids);
  // The getting-started guide has everything the older list had.
  await store.saveSettings(userId, { setUpAt: new Date(), setupListHidden: true });
  // Nothing in "What's new" is news to someone who has only just arrived.
  await updateUserSettingsAction({ onboardingDone: true, lastSeenChangelog: LATEST_CHANGELOG_ID ?? undefined });
  await countHours(userId);
}
