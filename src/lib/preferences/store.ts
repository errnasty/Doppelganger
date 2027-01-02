"use client";

import { clearActiveUser, getScopedItem, inheritsOldPrefs, isStillHere, scopedKey, setActiveUser } from "@/lib/settings";
import { withLook } from "./boot";
import { fromLegacy } from "./legacy";
import { ACTIVE_USER_KEY, MODE_KEY, RECORD_KEY } from "./keys";
import { applyLook, fadeColours, lookOf, resolveMode } from "./look";
import {
  DEFAULTS,
  PREFERENCES_VERSION,
  mergePreferences,
  parseEdit,
  parsePreferences,
  parseRecord,
  samePreferences,
  type Preferences,
  type PreferencesEdit,
  type PreferencesRecord,
  type SectionId,
} from "./schema";

/**
 * The one place preferences change. A change shows at once, is kept in this
 * browser at once, and reaches the account half a second after the last one.
 * Other open tabs follow through the browser's `storage` event.
 */
export type SyncState = "saved" | "saving" | "offline";

const SAVE_AFTER_MS = 500;

let record: PreferencesEdit | null = null;
/** Whose account changes go to. */
let owner: string | null = null;
let sync: SyncState = "saved";
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

const readHere = (): PreferencesEdit | null => {
  try {
    return parseEdit(JSON.parse(localStorage.getItem(scopedKey(RECORD_KEY)) ?? "null"));
  } catch {
    return null;
  }
};

const sharedItem = (key: string) => {
  try {
    // Or a new account would start in the last person's light or dark.
    if (!inheritsOldPrefs()) return null;
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

/** From before the record existed: 0 makes any saved record newer. */
const moved = (): PreferencesEdit => ({
  version: PREFERENCES_VERSION,
  updatedAt: 0,
  preferences: fromLegacy(getScopedItem, sharedItem),
});

const now = () => (record ??= readHere() ?? moved());

/** Everything in the look that has to do with colour, as last put on the page. */
let colours: string | null = null;
const coloursOf = ({ mode, attributes, variables }: ReturnType<typeof lookOf>) =>
  JSON.stringify([
    resolveMode(mode),
    ...["data-palette", "data-accent", "data-tab-colours", "data-contrast", "data-surface", "data-paper"].map((a) => attributes[a]),
    variables["--accent-light"],
    variables["--accent-dark"],
  ]);

/** Puts the preferences on the page. New colours fade in; anything else mustn't, as a fade holds up other movement. */
function wear(preferences: Preferences) {
  const look = lookOf(preferences);
  const next = coloursOf(look);
  if (colours !== null && colours !== next) fadeColours();
  colours = next;
  applyLook(look);
}

function keep(next: PreferencesEdit) {
  record = next;
  try {
    localStorage.setItem(scopedKey(RECORD_KEY), JSON.stringify(withLook(next)));
    // Signed-out pages stay in the mode the app was last in.
    localStorage.setItem(MODE_KEY, next.preferences.appearance.mode);
  } catch {
    // Storage is full or switched off: the account still keeps them.
  }
  wear(next.preferences);
  notify();
}

function setSync(next: SyncState) {
  if (sync === next) return;
  sync = next;
  notify();
}

async function push() {
  clearTimeout(timer);
  timer = undefined;
  // Once someone else is signed in, it would be saved as theirs.
  if (!owner || !isStillHere()) return;
  const whose = owner;
  const sent = now();
  try {
    const res = await fetch("/api/preferences", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sent),
      // Finishes even if the page is closed meanwhile.
      keepalive: true,
    });
    if (!res.ok) throw new Error(String(res.status));
    const { record: kept } = (await res.json()) as { record: unknown };
    const theirs = parseRecord(kept);
    if (owner !== whose) return;
    // What other devices changed is in the answer. What changed here since it was sent stays on top.
    if (theirs) {
      const { updatedAt, preferences } = now();
      if (samePreferences(preferences, sent.preferences)) keep(asBefore({ ...theirs, base: theirs }));
      else keep(asBefore({ ...theirs, updatedAt: Math.max(updatedAt, theirs.updatedAt), preferences: mergePreferences(sent.preferences, preferences, theirs.preferences, true), base: theirs }));
    }
    if (!timer) setSync("saved");
  } catch {
    if (owner === whose) setSync("offline");
  }
}

/** With the same object as before when nothing differs, so nothing on screen is drawn again. */
function asBefore(next: PreferencesEdit): PreferencesEdit {
  return record && samePreferences(record.preferences, next.preferences) ? { ...next, preferences: record.preferences } : next;
}

function changed(next: Preferences) {
  if (samePreferences(next, now().preferences)) return;
  // Later than what it replaces, even if this device's clock is behind.
  keep({ version: PREFERENCES_VERSION, updatedAt: Math.max(Date.now(), now().updatedAt + 1), preferences: next, base: now().base });
  if (!owner) return;
  clearTimeout(timer);
  timer = setTimeout(push, SAVE_AFTER_MS);
  setSync("saving");
}

/** Changes some of one section. */
export function setPreferences<S extends SectionId>(section: S, patch: Partial<Preferences[S]>) {
  const { preferences } = now();
  changed(parsePreferences({ ...preferences, [section]: { ...preferences[section], ...patch } }));
}

/** Takes on a whole set, such as an imported file or the one from before a reset. */
export function replacePreferences(next: unknown) {
  changed(parsePreferences(next));
}

/** Back to how it started: one section, or everything. */
export function resetPreferences(section?: SectionId) {
  changed(section ? { ...now().preferences, [section]: DEFAULTS[section] } : DEFAULTS);
}

/** What this browser kept and what the account has. */
function together(here: PreferencesEdit, account: PreferencesRecord): PreferencesEdit {
  // Kept before it was noted what it started from: the newer one counts.
  if (!here.base) return { ...(account.updatedAt && account.updatedAt >= here.updatedAt ? account : here), base: account };
  // A page kept from earlier, with the account as it was then.
  if (here.base.updatedAt > account.updatedAt) return here;
  if (samePreferences(here.preferences, here.base.preferences)) return { ...account, base: account };
  const mineWins = here.updatedAt >= account.updatedAt;
  return { ...here, updatedAt: Math.max(here.updatedAt, account.updatedAt), preferences: mergePreferences(here.base.preferences, here.preferences, account.preferences, mineWins), base: account };
}

/** Called once the app knows who is signed in, with what their account has. */
export function attachAccount(userId: string, account: PreferencesRecord | null) {
  setActiveUser(userId);
  owner = userId;
  const theirs = account ?? { version: PREFERENCES_VERSION, updatedAt: 0, preferences: DEFAULTS };
  const best = together(readHere() ?? moved(), theirs);
  const unsaved = !samePreferences(best.preferences, best.base!.preferences);
  if (!best.updatedAt && unsaved) best.updatedAt = Date.now();
  keep(asBefore(best));
  if (unsaved) {
    setSync("saving");
    void push();
  }
}

export const readPreferences = (): Preferences => now().preferences;
export const readSync = (): SyncState => sync;

export function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

/** Follows the device's own light or dark, other tabs, and the connection coming back. */
export function watchOutside() {
  // Already on the page, from before the first paint (boot.ts).
  colours ??= coloursOf(lookOf(now().preferences));
  const dark = matchMedia("(prefers-color-scheme: dark)");
  const onDark = () => {
    wear(now().preferences);
    notify();
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key !== null && e.key !== ACTIVE_USER_KEY && e.key !== scopedKey(RECORD_KEY)) return;
    record = readHere() ?? moved();
    wear(record.preferences);
    notify();
  };
  const onOnline = () => {
    if (sync === "offline") void push();
  };
  // A phone can close the app without another word once it's out of sight.
  const onHide = () => {
    if (document.visibilityState === "hidden" && timer) void push();
  };
  dark.addEventListener("change", onDark);
  window.addEventListener("storage", onStorage);
  window.addEventListener("online", onOnline);
  document.addEventListener("visibilitychange", onHide);
  return () => {
    dark.removeEventListener("change", onDark);
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("online", onOnline);
    document.removeEventListener("visibilitychange", onHide);
  };
}

/** Before signing out: sends a change that is still waiting. */
export const settlePreferences = async () => void (timer && (await push()));

/** Signed out: this browser's own record counts again. */
export function detachAccount() {
  clearTimeout(timer);
  timer = undefined;
  owner = null;
  clearActiveUser();
  record = null;
}
