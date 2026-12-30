import type { CookieOptions } from "@supabase/ssr";

/**
 * How the session is kept in a browser. Only the server reads and writes it, so
 * no script on a page can. The library's own defaults are for apps that sign in
 * from the browser. A session from before this gets it when it's next renewed.
 */
export const SESSION_COOKIE: CookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
};

/** The session's own cookies: in parts when it's long, and the key a reset link needs. */
export const isSessionCookie = (name: string) => /^sb-.+-auth-token/.test(name);
