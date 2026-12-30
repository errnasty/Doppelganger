import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { vouchedUser } from "@/lib/supabase/vouch";
import { mayUseApp } from "@/lib/people/list";
import { ensureProfile } from "@/lib/profile/ensure";
import { NOT_IN_SAMPLE, openSampleOf, SampleError } from "@/lib/sample/account";

/**
 * React.cache() memoizes by argument identity for the lifetime of a single
 * server request. Layout + page + nested server actions all share the same
 * Supabase client + auth round-trip instead of running it 2-3 times.
 *
 * Every path ends in withProfile(): someone who hasn't been let in is treated
 * as signed out, and an allowed user's `profiles` row is created on first
 * sight (there is no auth.users trigger in the app's database).
 *
 * This is also where someone looking around with sample data becomes that
 * sample account, so no query further on has to know: `user.id` is the
 * sample's, and `sampleOf` is their own. A sample can only be reached by the
 * person it was made for (src/lib/sample/account.ts).
 */
async function withProfile<T extends { user: User | null }>(auth: T): Promise<T & { sampleOf: string | null }> {
  const { user } = auth;
  if (!user) return { ...auth, sampleOf: null };
  if (!(await mayUseApp(user.email))) return { ...auth, user: null, sampleOf: null };
  await ensureProfile(user.id, user.email ?? null);
  const sample = await openSampleOf(user.id);
  return sample ? { ...auth, user: { ...user, id: sample }, sampleOf: user.id } : { ...auth, sampleOf: null };
}

const getAuthOnce = cache(async () => withProfile(await resolveAuth()));

async function resolveAuth() {
  const supabase = await createSupabaseServerClient();
  // The proxy verified this request's token moments ago and passed the result
  // on, sealed (see vouch.ts). Reusing it skips a second Auth-server round-trip
  // per render: previously every navigation paid the auth latency twice.
  try {
    const user = vouchedUser(await headers());
    if (user) return { user, supabase };
  } catch {
    // headers() unavailable (unexpected caller): fall through to a direct
    // verification.
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { user, supabase };
}

/** Returns the current Supabase user or redirects to /login. Use in server components & server actions. */
export async function requireUser() {
  const { user, supabase, sampleOf } = await getAuthOnce();
  if (!user) redirect("/login");
  return { user, supabase, sampleOf };
}

/** Whether this request is someone looking around with sample data. */
export const inSample = async () => (await getAuthOnce()).sampleOf !== null;

/** For what reaches beyond the app, such as a watch, a bank or a phone: the sample has none. */
export async function refuseInSample() {
  if (await inSample()) throw new SampleError(NOT_IN_SAMPLE);
}

/** Same as requireUser but returns a JSON-shaped error for API routes (no redirect). */
export async function getApiUser() {
  const { user, supabase, sampleOf } = await getAuthOnce();
  if (!user) {
    return { user: null as null, supabase, sampleOf: null, error: { status: 401, message: "Unauthorized" } };
  }
  return { user, supabase, sampleOf, error: null };
}
