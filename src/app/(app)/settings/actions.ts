"use server";

import { failed } from "@/lib/problems/report";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { takePersonOut } from "@/lib/people/list";
import { vitals, VitalsError, vitalsConfigured } from "@/lib/vitals/client";

export type DeleteAccountResult = { ok: true } | { ok: false; error: string };

/**
 * Permanently deletes the calling user's account and ALL their data.
 *
 * Order matters:
 * 0. Body data lives in Vitals, which needs this session to agree, so it goes
 *    while the session still works. If it fails, nothing has been deleted.
 * 1. Deleting the profiles row cascades through every other user table (each
 *    has a foreign key to profiles.id with on delete cascade).
 * 2. Then the Supabase Auth user is removed via the service-role admin API,
 *    which invalidates every session/refresh token.
 *
 * Step 1 runs first so that even if the admin API call fails the user's
 * data is already gone; a retry (or manual dashboard delete) only has the
 * bare auth record left to clean up.
 */
export async function deleteAccountAction(confirmation: string): Promise<DeleteAccountResult> {
  // Server-side re-check of the type-DELETE confirmation. UI enforces it too;
  // this makes the action safe even if called directly.
  if (confirmation !== "DELETE") {
    return { ok: false, error: "Confirmation phrase mismatch." };
  }

  const { user, sampleOf } = await requireUser();
  if (sampleOf) return { ok: false, error: "You're looking at sample data. Choose \"Use my own data\" at the top first." };

  const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
  const admin = createSupabaseAdminClient();
  if (!admin) {
    return {
      ok: false,
      error: "Server is missing SUPABASE_SERVICE_ROLE_KEY — deletion unavailable.",
    };
  }

  if (vitalsConfigured()) {
    try {
      await vitals("/auth/me", { method: "DELETE", schema: z.null() });
    } catch (err) {
      if (!(err instanceof VitalsError)) throw err;
      return { ok: false, error: `Nothing was deleted: ${err.message}` };
    }
  }

  try {
    await db.delete(profiles).where(eq(profiles.id, user.id));
    if (user.email) await takePersonOut(user.email);
  } catch (err) {
    return {
      ok: false,
      error: await failed("Settings: deleting the account", err, "Couldn't delete your data", user.id),
    };
  }

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) {
    // Data is gone; only the bare auth record remains. Surface it so the
    // owner can finish the cleanup in the Supabase dashboard if needed.
    return { ok: false, error: `Data deleted, but removing the login failed: ${error.message}` };
  }

  return { ok: true };
}
