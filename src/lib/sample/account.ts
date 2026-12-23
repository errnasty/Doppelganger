import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";

/**
 * Looking around with sample data.
 *
 * The sample is an account of its own, next to the person's: its own profile
 * and so its own rows in every table, which means nothing made up can ever be
 * mixed into, or counted with, what is theirs. One cookie says that this browser
 * is looking at it. `getAuthOnce` (src/lib/auth.ts) then answers with the
 * sample's id, and leaving deletes the lot.
 *
 * The cookie grants nothing: it only counts when it names the sample of the
 * person who is signed in, worked out here from their own id.
 */
export const SAMPLE_COOKIE = "dg-sample";

/** Said wherever something reaches beyond the sample: a watch, a bank, a phone. */
export const NOT_IN_SAMPLE = "This needs your own data. Choose “Use my own data” at the top first.";

/** Thrown where something needs a real watch, bank or phone. Its message is shown as it is. */
export class SampleError extends Error {
  readonly name = "SampleError";
}

/** The one sample account a person can have, always the same. */
export function sampleIdFor(userId: string): string {
  const hex = createHash("sha256").update(`sample:${userId}`).digest("hex");
  // Laid out as a version 8 (custom) UUID.
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** The sample this browser is looking at, if it is this person's and still there. */
export async function openSampleOf(userId: string): Promise<string | null> {
  const id = sampleIdFor(userId);
  if ((await cookies()).get(SAMPLE_COOKIE)?.value !== id) return null;
  // Left on another device, it is gone, and this browser is back on their own data.
  const [row] = await db
    .select({ id: profiles.id })
    .from(profiles)
    .where(and(eq(profiles.id, id), eq(profiles.sampleOf, userId)))
    .limit(1);
  return row?.id ?? null;
}
