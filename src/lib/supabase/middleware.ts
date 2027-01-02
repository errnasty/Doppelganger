import { createHash, randomBytes } from "node:crypto";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { contentPolicy, NONCE_HEADER } from "@/lib/csp";
import { EARLY_TAPS } from "@/lib/early-taps";
import { askToBeLetIn, mayUseApp } from "@/lib/people/list";
import { BOOT } from "@/lib/preferences/boot";
import { report } from "@/lib/problems/report";
import { SESSION_COOKIE } from "@/lib/supabase/cookies";
import { isLooking, whoIsSignedIn } from "@/lib/supabase/verify";
import { SIGNED_OUT } from "@/lib/ui/said";
import { VERIFIED_USER_HEADER, vouchFor } from "@/lib/supabase/vouch";

/** The two scripts on every page (app/layout.tsx). They never change, so they are known by what they say. */
const EVERY_PAGE = [BOOT, EARLY_TAPS].map((script) => `'sha256-${createHash("sha256").update(script).digest("base64")}'`).join(" ");

const PRIVATE = "private, no-store";
/**
 * Routes whose answers the person's own browser may keep. They say so
 * themselves, also as private; what is set here would take the place of that.
 */
const KEPT_BY_BROWSER = /^\/api\/(sidebar|feedback\/[^/]+\/picture)$/;

/**
 * Hands on a session that was renewed on the way. The sign-in page and the guide
 * are made once and may be kept for a year by whatever sits in front of the app.
 * With someone's session in it, that copy would sign in everybody who gets it.
 */
function withSession(renewed: NextResponse, response: NextResponse): NextResponse {
  for (const cookie of renewed.cookies.getAll()) {
    response.cookies.set(cookie);
    response.headers.set("cache-control", PRIVATE);
  }
  return response;
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: SESSION_COOKIE,
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // IMPORTANT: do not run code between createServerClient() and the auth call.
  const verified = await whoIsSignedIn(supabase, { looking: isLooking(request) });
  // An authentic account that hasn't been let in is treated as signed
  // out everywhere: Supabase's sign-up toggle is one dashboard click from
  // letting anyone in, so the app does not rely on it.
  const user = verified && (await mayUseApp(verified.email)) ? verified : null;

  const pathname = request.nextUrl.pathname;
  const isAuthRoute =
    // Public marketing/reference pages. NOTE: "/" must be matched EXACTLY —
    // startsWith("/") would make every route public. The landing page itself
    // sends a logged-in visitor on into the app, unless they asked for it.
    pathname === "/" ||
    pathname.startsWith("/guide") ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/signup") ||
    pathname.startsWith("/forgot-password") ||
    pathname.startsWith("/reset-password") ||
    pathname.startsWith("/auth") ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/api/mcp");

  // Their account works, but this app isn't open to them. Without being told,
  // they would sign in and find the front page again, time after time.
  if (verified && !user && (pathname === "/" || !isAuthRoute)) {
    await askToBeLetIn(verified.email).catch((err) => report("Sign-in: asking to be let in", err));
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "?error=not_invited";
    const response = NextResponse.redirect(url);
    return withSession(supabaseResponse, response);
  }

  if (!user && !isAuthRoute) {
    // A screen that asks in the background can't use a sign-in page for an
    // answer. A link to a download is opened like a page, and still gets one.
    if (pathname.startsWith("/api/") && request.headers.get("sec-fetch-mode") !== "navigate") {
      return NextResponse.json({ error: SIGNED_OUT }, { status: 401, headers: { "cache-control": PRIVATE } });
    }
    const url = request.nextUrl.clone();
    // With what followed it: a broker's page sends people back with a code there.
    const wanted = pathname + url.search;
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("redirect", wanted);
    return NextResponse.redirect(url);
  }

  // Forward the verified user to the server render (and strip any spoofed
  // incoming copy). Headers are snapshotted AFTER the auth call so the cookie
  // mutations from a token refresh are included; the cookies already written
  // to supabaseResponse (Set-Cookie for the browser) are re-applied onto the
  // rebuilt response.
  const forwardedHeaders = new Headers(request.headers);
  forwardedHeaders.delete(VERIFIED_USER_HEADER);
  if (user) forwardedHeaders.set(VERIFIED_USER_HEADER, vouchFor(user));
  forwardedHeaders.delete(NONCE_HEADER);
  // A signed-in page runs only scripts with this visit's number, so nothing that
  // finds its way into the page's text can. Next puts it on its own from this header.
  let policy: string | null = null;
  if (user && !isAuthRoute && !pathname.startsWith("/api/") && !request.headers.has("rsc")) {
    const nonce = randomBytes(16).toString("base64");
    policy = contentPolicy(`'nonce-${nonce}' ${EVERY_PAGE}`);
    forwardedHeaders.set(NONCE_HEADER, nonce);
    forwardedHeaders.set("content-security-policy", policy);
  }
  const finalResponse = NextResponse.next({ request: { headers: forwardedHeaders } });
  if (policy) finalResponse.headers.set("content-security-policy", policy);
  // An answer about one person's things is theirs alone, and out of date at once.
  if (pathname.startsWith("/api/") && !KEPT_BY_BROWSER.test(pathname)) finalResponse.headers.set("cache-control", PRIVATE);
  return withSession(supabaseResponse, finalResponse);
}
