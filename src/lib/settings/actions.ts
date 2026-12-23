"use server";

import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { userSettings, type UserSettingsData } from "@/lib/db/schema";
import { isOwner } from "@/lib/allowed-emails";
import { requireUser } from "@/lib/auth";

/**
 * Shallow-merge a patch into the user's settings JSONB (upsert). Top-level keys
 * in `patch` replace existing ones, so nested objects (e.g. `wipLimits`) must be
 * sent whole. Returns `{ ok }`.
 */
export async function updateUserSettingsAction(patch: Omit<Partial<UserSettingsData>, "preferences">) {
  const { user } = await requireUser();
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
