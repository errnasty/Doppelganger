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

// From before these were kept apart per person, by how their keys begin.
// preferences/legacy.ts still looks for the ones left out.
const UNNAMED = /^(?!reader\.prefs\.|feeds\.(compact|autoReadOnScroll)\.)(review\.pendingGrades|brief|directory|feeds|feedsNav|docquery|reader|resume|article\.progress)\./;
/** Nobody but this browser has these, so they stay when it isn't known whose they are. */
const ONLY_HERE = /^(review\.pendingGrades|docquery|reader\.highlights)\./;

/** Whose page this is. Another tab can sign someone else in; this one stays who it was until it leaves. */
let here: string | null = null;

/** Whether this browser is still signed in as whoever this page was made for. */
export function isStillHere(): boolean {
  try {
    return here === null || localStorage.getItem(ACTIVE_USER_KEY) === here;
  } catch {
    return true;
  }
}

export function getActiveUserHash(): string | null {
  if (typeof window === "undefined") return null;
  if (here) return here;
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
    here = hash;
    localStorage.setItem(ACTIVE_USER_KEY, hash);
    nameTheUnnamed(hash);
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

/**
 * Puts what was kept without a name under this person's. With a second person's
 * things in this browser too, nobody can say whose it was: what the account can
 * make again is dropped, and the rest stays for both. Neither is shown the
 * other's, as it goes by articles and cards only one of them has.
 */
function nameTheUnnamed(hash: string) {
  const keys = Object.keys(localStorage);
  const shared = keys.some((key) => key.includes(".u_") && !key.endsWith(`.u_${hash}`));
  for (const key of keys) {
    if (key.includes(".u_") || !UNNAMED.test(key)) continue;
    const named = `${key}.u_${hash}`;
    const stays = shared && ONLY_HERE.test(key);
    if ((!shared || stays) && localStorage.getItem(named) === null) localStorage.setItem(named, localStorage.getItem(key)!);
    if (!stays) localStorage.removeItem(key);
  }
}

/** Forget the active account (sign-out). Scoped prefs stay in place so the
 *  account gets its look back instantly on the next sign-in. */
export function clearActiveUser() {
  if (typeof window === "undefined") return;
  here = null;
  try {
    localStorage.removeItem(ACTIVE_USER_KEY);
  } catch {
    // ignore
  }
}

/** Whether what this browser kept before it told people apart can be this person's: the first one's only. */
export function inheritsOldPrefs(): boolean {
  try {
    const hash = getActiveUserHash();
    return !hash || localStorage.getItem(LEGACY_CLAIMED_KEY) === hash;
  } catch {
    return false;
  }
}

/** `localStorage`, each name kept apart per person. Throws where that does. */
export const ownStorage = {
  getItem: (base: string): string | null => localStorage.getItem(scopedKey(base)),
  setItem: (base: string, value: string): void => localStorage.setItem(scopedKey(base), value),
  removeItem: (base: string): void => localStorage.removeItem(scopedKey(base)),
};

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
