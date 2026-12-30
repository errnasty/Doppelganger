import { describe } from "@/lib/problems/describe";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";

// There is no `auth` schema in the app's database (Supabase handles sign-in
// only; the data lives in the Railway Postgres), so no trigger can create a
// profile when an account is made. Instead the first authenticated request
// creates it. Every user-owned table has a foreign key to profiles.id, so this
// must run before anything else writes for the user.
//
// Memoised per process: after the first success it costs nothing. The row can
// still go away while the process lives, when someone deletes their account and
// then signs in again. They land on the welcome, which passes `again` to look
// for real, so nothing they press there can fail for want of the row.
const ensured = new Set<string>();

export async function ensureProfile(userId: string, email?: string | null, { again = false } = {}): Promise<void> {
  if (!again && ensured.has(userId)) return;
  try {
    await db.insert(profiles).values({ id: userId, email: email ?? null }).onConflictDoNothing();
    ensured.add(userId);
  } catch (err) {
    console.warn("ensureProfile failed:", describe(err).detail);
  }
}
