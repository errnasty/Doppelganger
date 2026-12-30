import { cookies } from "next/headers";
import { report } from "@/lib/problems/report";
import { isSessionCookie } from "@/lib/supabase/cookies";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Ends the session, and signs this browser out whatever the sign-in server
 * answers. A route rather than an action: an action that changes cookies draws
 * the page it was called from again, for someone who is no longer there.
 */
export async function POST() {
  const { error } = await (await createSupabaseServerClient()).auth.signOut();
  if (error && !(error.status && error.status < 500)) report("Sign-in: signing out", error);
  const kept = await cookies();
  for (const { name } of kept.getAll()) if (isSessionCookie(name)) kept.delete(name);
  return new Response(null, { status: 204 });
}
