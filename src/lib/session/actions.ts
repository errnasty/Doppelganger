"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { checkIpRateLimit, isIpBlocked, requestIp } from "@/lib/ip-rate-limit";
import { report } from "@/lib/problems/report";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Signing in and up. It happens here rather than in the browser, so that the
 * session is only ever in a cookie no script can read. Signing out is a route
 * (app/auth/signout).
 */
export type SessionResult<T = null> = { ok: true; data: T } | { ok: false; error: string };

const Email = z.string().trim().max(254).pipe(z.email("Enter your email address, like you@example.com."));
/** Longer than anyone types. The sign-in server only looks at the first 72 bytes. */
const Password = z.string().min(1).max(1000);

const TOO_MANY = "Too many tries. Wait a few minutes, then try again.";
const WRONG_IN_15_MINUTES = 20;
const EMAILS_AN_HOUR = 20;

type AuthFailure = { message: string; status?: number };

/** The sign-in server's own words, which auth-errors.ts puts more plainly, unless it's the one in trouble. */
function refused(doing: string, err: AuthFailure): { ok: false; error: string } {
  if (err.status && err.status < 500) return { ok: false, error: err.message };
  report(`Sign-in: ${doing}`, err);
  return { ok: false, error: "The sign-in service can't be reached right now. Try again in a minute." };
}

const badInput = (err: z.ZodError): { ok: false; error: string } => ({ ok: false, error: err.issues[0]?.message ?? "Check what you typed." });

export async function signInAction(input: { email: string; password: string }): Promise<SessionResult<string>> {
  const parsed = z.object({ email: Email, password: Password }).safeParse(input);
  if (!parsed.success) return badInput(parsed.error);
  // Only wrong passwords count, so nobody is held up by signing in often.
  const key = `sign-in:${requestIp(await headers())}`;
  if (isIpBlocked(key, WRONG_IN_15_MINUTES)) return { ok: false, error: TOO_MANY };
  const { data, error } = await (await createSupabaseServerClient()).auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.status === 400) checkIpRateLimit(key, WRONG_IN_15_MINUTES, 900);
    return refused("checking the password", error);
  }
  return { ok: true, data: data.user.id };
}

/** `data` is null when they have to confirm their address first. */
export async function signUpAction(input: { email: string; password: string }): Promise<SessionResult<string | null>> {
  const parsed = z.object({ email: Email, password: Password.min(8, "Use at least 8 characters.") }).safeParse(input);
  if (!parsed.success) return badInput(parsed.error);
  if (!checkIpRateLimit(`sign-up:${requestIp(await headers())}`, EMAILS_AN_HOUR, 3600).allowed) return { ok: false, error: TOO_MANY };
  const { data, error } = await (await createSupabaseServerClient()).auth.signUp(parsed.data);
  if (error) return refused("making an account", error);
  return { ok: true, data: data.session ? (data.user?.id ?? null) : null };
}

export async function sendResetAction(email: string): Promise<SessionResult> {
  const parsed = Email.safeParse(email);
  if (!parsed.success) return badInput(parsed.error);
  const from = await headers();
  if (!checkIpRateLimit(`reset:${requestIp(from)}`, EMAILS_AN_HOUR, 3600).allowed) return { ok: false, error: TOO_MANY };
  // Next has checked it against the address asked for, and Supabase only sends
  // links to the addresses on its own list.
  const app = from.get("origin") ?? process.env.NEXT_PUBLIC_APP_URL ?? "";
  const { error } = await (await createSupabaseServerClient()).auth.resetPasswordForEmail(parsed.data, {
    redirectTo: `${app}/auth/callback?redirect=/reset-password`,
  });
  return error ? refused("sending a reset link", error) : { ok: true, data: null };
}

/** For whoever the session says is signed in, whether by their password or by a reset link. */
export async function setPasswordAction(password: string): Promise<SessionResult> {
  const parsed = Password.min(8, "Use at least 8 characters.").safeParse(password);
  if (!parsed.success) return badInput(parsed.error);
  const { error } = await (await createSupabaseServerClient()).auth.updateUser({ password: parsed.data });
  return error ? refused("changing a password", error) : { ok: true, data: null };
}
