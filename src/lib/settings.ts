"use client";

import { ACTIVE_USER_KEY, userHash } from "@/lib/preferences/keys";

// What this browser keeps for one signed-in account. Keys are scoped (see
// scopedKey) so two people sharing a browser don't share drafts or choices.
// How the app looks and behaves is in lib/preferences.

export { ACTIVE_USER_KEY };
export const ASK_MODEL_KEY = "ask.model.v1"; // shared by Ask / reader panels
/** One-shot flag: which account inherited the pre-scoping (legacy) prefs. */
const LEGACY_CLAIMED_KEY = "app.prefsClaimed.v1";

// Every per-user pref key. Used for the one-time legacy migration on login.
const SCOPED_PREF_KEYS = [
  "app.palette.v1",
  "app.fontFamily.v1",
  "app.fontScale.v1",
  "app.reduceMotion.v1",
  ASK_MODEL_KEY,
];

export function getActiveUserHash(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(ACTIVE_USER_KEY);
  } catch {
    return null;
  }
}

/** `base` for signed-out pages; `base.u_<hash>` once an account is active. */
export function scopedKey(base: string): string {
  const hash = getActiveUserHash();
  return hash ? `${base}.u_${hash}` : base;
}

/**
 * Record which account owns this browser session's prefs. The first account
 * ever marked active inherits the old un-scoped values (people upgrading keep
 * their look); every later account starts from defaults. Call on login/signup
 * and from the app shell (covers sessions that predate scoping).
 */
export function setActiveUser(userId: string) {
  if (typeof window === "undefined") return;
  try {
    const hash = userHash(userId);
    localStorage.setItem(ACTIVE_USER_KEY, hash);
    const claimed = localStorage.getItem(LEGACY_CLAIMED_KEY);
    if (claimed && claimed !== hash) return;
    localStorage.setItem(LEGACY_CLAIMED_KEY, hash);
    for (const base of SCOPED_PREF_KEYS) {
      const legacy = localStorage.getItem(base);
      if (legacy !== null && localStorage.getItem(`${base}.u_${hash}`) === null) {
        localStorage.setItem(`${base}.u_${hash}`, legacy);
      }
    }
  } catch {
    // localStorage unavailable — prefs just stay session-default.
  }
}

/** Forget the active account (sign-out). Scoped prefs stay in place so the
 *  account gets its look back instantly on the next sign-in. */
export function clearActiveUser() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(ACTIVE_USER_KEY);
  } catch {
    // ignore
  }
}

/** Read/write a per-user pref by its base key. */
export function getScopedItem(base: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(scopedKey(base));
  } catch {
    return null;
  }
}

export function setScopedItem(base: string, value: string) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(scopedKey(base), value);
  } catch {
    // ignore
  }
}
