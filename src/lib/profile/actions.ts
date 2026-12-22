"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { requireUser } from "@/lib/auth";
import { isTimezone } from "@/lib/days";

/**
 * Set the user's display name (shown in the Today greeting and the sidebar
 * masthead). First UI write path to profiles.displayName. An empty string
 * clears the name (falls back to the email-derived greeting).
 */
export async function updateDisplayNameAction(displayName: string) {
  const { user } = await requireUser();
  const trimmed = displayName.trim().slice(0, 60);
  await db
    .update(profiles)
    .set({ displayName: trimmed || null, updatedAt: new Date() })
    .where(eq(profiles.id, user.id));
  revalidatePath("/home");
  revalidatePath("/today");
  revalidatePath("/settings");
  return { ok: true as const, displayName: trimmed || null };
}

/** Saves where this person's days begin, as reported by their browser. */
export async function saveTimezoneAction(timezone: string) {
  const { user } = await requireUser();
  if (typeof timezone !== "string" || timezone.length > 64 || !isTimezone(timezone)) return;
  await db.update(profiles).set({ timezone, updatedAt: new Date() }).where(eq(profiles.id, user.id));
}
