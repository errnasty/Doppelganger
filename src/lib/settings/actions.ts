"use server";

import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { userSettings } from "@/lib/db/schema";
import { isOwner } from "@/lib/allowed-emails";
import { requireUser } from "@/lib/auth";

const short = z.string().max(120);
const difficulty = z.enum(["easy", "medium", "hard"]);
const howMany = z.number().int().min(1).max(200);

/**
 * What a browser may change here, and how much of it. The record's other parts
 * (how the app looks, the guide, stories followed) each have their own way in.
 */
const Patch = z.strictObject({
  aiModel: short.nullish(),
  wipLimits: z.record(short, z.number().min(0).max(1000)).refine((r) => Object.keys(r).length <= 20).optional(),
  autoSummarizeOnOpen: z.boolean().optional(),
  flashcardDifficulty: difficulty.optional(),
  flashcardCount: howMany.optional(),
  quizDifficulty: difficulty.optional(),
  quizCount: howMany.optional(),
  lastSeenChangelog: short.optional(),
  onboardingDone: z.boolean().optional(),
  interests: z.array(short).max(50).optional(),
  briefLevel: z.enum(["concise", "standard", "deep"]).optional(),
  briefTopics: z.array(short).max(100).optional(),
  customDesks: z
    .array(z.object({ id: short, label: short, desk: z.string().max(500), keywords: z.array(short).max(50) }))
    .max(20)
    .optional(),
  briefInstructions: z.string().max(10_000).optional(),
});

/**
 * Shallow-merge a patch into the user's settings JSONB (upsert). Top-level keys
 * in `patch` replace existing ones, so nested objects (e.g. `wipLimits`) must be
 * sent whole. Returns `{ ok }`.
 */
export async function updateUserSettingsAction(input: z.input<typeof Patch>) {
  const { user } = await requireUser();
  const patch = Patch.parse(input);
  if ("aiModel" in patch && !isOwner(user.email)) throw new Error("Only the owner of this app can change its AI model.");
  await db
    .insert(userSettings)
    .values({ userId: user.id, settings: patch, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: userSettings.userId,
      set: {
        // jsonb `||` concat = shallow merge of the two objects.
        settings: sql`${userSettings.settings} || ${JSON.stringify(patch)}::jsonb`,
        updatedAt: new Date(),
      },
    });
  revalidatePath("/directory");
  // Settings draws from these again whenever one of its sections is opened.
  revalidatePath("/settings");
  return { ok: true as const };
}
