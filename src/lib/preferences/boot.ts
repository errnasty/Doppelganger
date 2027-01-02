import { ACTIVE_USER_KEY, MODE_KEY, RECORD_KEY, userHash } from "./keys";
import { lookOf, type Look } from "./look";
import type { PreferencesEdit } from "./schema";

/** A record as this browser stores it: with its look worked out. */
export type StoredRecord = PreferencesEdit & { look: Look };

export const withLook = (record: PreferencesEdit): StoredRecord => ({ ...record, look: lookOf(record.preferences) });

/**
 * Runs in <body> before anything is painted, so no page ever shows in the wrong
 * look first. It does what applyLook does, by hand: it can't wait for the app's
 * own code. It leaves `__look` behind for bootAccount. People from before the
 * record still have their colours in the old keys, until the app moves them.
 */
export const BOOT = `(function () {
  var root = document.documentElement;
  window.__look = function (look) {
    for (var a in look.attributes) root.setAttribute(a, look.attributes[a]);
    for (var v in look.variables) look.variables[v] ? root.style.setProperty(v, look.variables[v]) : root.style.removeProperty(v);
    var dark = look.mode === "dark" || (look.mode !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
    root.classList.remove(dark ? "light" : "dark");
    root.classList.add(dark ? "dark" : "light");
    root.style.colorScheme = dark ? "dark" : "light";
  };
  var look = { mode: "system", attributes: {}, variables: {} };
  try {
    var hash = localStorage.getItem("${ACTIVE_USER_KEY}"), scope = hash ? ".u_" + hash : "";
    var record = JSON.parse(localStorage.getItem("${RECORD_KEY}" + scope) || "null");
    if (record && record.look) look = record.look;
    else {
      look.mode = localStorage.getItem("${MODE_KEY}") || "system";
      var palette = localStorage.getItem("app.palette.v1" + scope);
      if (palette) look.attributes["data-palette"] = palette;
    }
  } catch (e) {}
  window.__look(look);
})()`;

/**
 * Runs at the top of the signed-in app, before its content: the account's own
 * record, if it's newer than this browser's, replaces it and shows at once. On
 * a new device that means the right look on the very first page.
 */
export function bootAccount(userId: string, record: PreferencesEdit | null): string {
  // "<" can't end the script early once it's written as an escape.
  const given = JSON.stringify(record && withLook(record)).replace(/</g, "\\u003c");
  return `(function () {
  try {
    var hash = "${userHash(userId)}", key = "${RECORD_KEY}.u_" + hash, account = ${given};
    localStorage.setItem("${ACTIVE_USER_KEY}", hash);
    var record = JSON.parse(localStorage.getItem(key) || "null");
    // A change made here that never reached the account is put together with it by the app (store.ts).
    var unsaved = record && record.base && JSON.stringify(record.preferences) !== JSON.stringify(record.base.preferences);
    if (account && !(record && record.look && (unsaved || record.updatedAt >= account.updatedAt))) {
      record = account;
      account.base = { version: account.version, updatedAt: account.updatedAt, preferences: account.preferences };
      localStorage.setItem(key, JSON.stringify(account));
    }
    if (record && record.look) window.__look(record.look);
  } catch (e) {}
})()`;
}
