import { explainFailure } from "@/lib/problems/browser";

/** Mistakes and dead ends the sign-in forms have their own words for. */
export type AuthProblem = { kind: "credentials" | "unconfirmed" | "taken" | "expired" | "other"; text: string };

const KNOWN: [RegExp, AuthProblem["kind"], string][] = [
  [/invalid login credentials|invalid_credentials/i, "credentials", "That email and password don't match."],
  [/not confirmed/i, "unconfirmed", "Confirm your email first. The link is in the message we sent you."],
  [/already (been )?registered|already exists/i, "taken", "There's already an account with this email."],
  [/session missing|session.*not found|jwt expired/i, "expired", "This reset link has expired or was already used."],
  [/different from the old/i, "other", "That's your current password. Pick a new one."],
  [/rate limit|too many|only request this after/i, "other", "Too many tries. Wait a minute, then try again."],
];

/** Why signing in or up failed. Only a real fault gets a reference to look up. */
export function authProblem(doing: string, err: unknown): AuthProblem {
  const text = err instanceof Error ? err.message : String(err);
  for (const [pattern, kind, words] of KNOWN) if (pattern.test(text)) return { kind, text: words };
  return { kind: "other", text: explainFailure(doing, err) };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const emailError = (email: string) => (EMAIL.test(email.trim()) ? undefined : "Enter your email address, like you@example.com.");
export const passwordError = (password: string) => (password.length >= 8 ? undefined : "Use at least 8 characters.");
export const confirmError = (password: string, confirm: string) =>
  password === confirm ? undefined : "This doesn't match the password above.";

/** Moves to the first field with a mistake, and says whether there was one. */
export function focusFirst(errors: Record<string, string | undefined>): boolean {
  const id = Object.keys(errors).find((k) => errors[k]);
  if (!id) return false;
  document.getElementById(id)?.focus();
  return true;
}
