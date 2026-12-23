import type { SupabaseClient, User } from "@supabase/supabase-js";

/**
 * Who is signed in, without asking the sign-in server on every request.
 *
 * It signs each token with a key whose public half anyone can fetch, so a token
 * can be checked right here: signature, expiry and all. The library keeps that
 * public half in memory for ten minutes, and refreshes a token that ran out.
 *
 * What this can't see is an account closed in the last hour, before its token
 * runs out. So it is only for looking: whatever changes something asks the
 * server, as does anything that can't be checked here.
 */
export async function whoIsSignedIn(supabase: SupabaseClient, { looking }: { looking: boolean }): Promise<User | null> {
  if (looking) {
    const { data } = await supabase.auth.getClaims().catch(() => ({ data: null }));
    const claims = data?.claims;
    if (claims?.sub && claims.role === "authenticated") {
      return {
        id: claims.sub,
        email: claims.email,
        user_metadata: claims.user_metadata ?? {},
        app_metadata: claims.app_metadata ?? {},
        aud: "authenticated",
        // Not in the token, and nothing here reads it.
        created_at: "",
      };
    }
  }
  const { data } = await supabase.auth.getUser();
  return data.user;
}

/** A request that only looks: no form, no upload, no server action. */
export const isLooking = (request: { method: string; headers: Headers }) =>
  (request.method === "GET" || request.method === "HEAD") && !request.headers.has("next-action");
