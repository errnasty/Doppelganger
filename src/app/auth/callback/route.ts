import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { safeRedirectPath } from "@/lib/auth-redirect";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return redirectHere(safeRedirectPath(searchParams.get("redirect")));
  }

  return redirectHere("/login?error=auth_callback_failed");
}

/**
 * Behind Railway's proxy `request.url` says localhost, so a full address built from it
 * sends people nowhere. A bare path is resolved by the browser against the address it
 * is really on.
 */
function redirectHere(path: string) {
  return new NextResponse(null, { status: 307, headers: { Location: path } });
}
