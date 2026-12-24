"use client";

import { useEffect } from "react";
import { isConnectionLost } from "@/lib/ui/severed";

const GUARD_KEY = "app.chunkReload.v2";
/**
 * How long one automatic reload suppresses the next. Long enough to cover the
 * reload itself failing the same way (which is immediate), short enough that
 * the following deploy is treated as a fresh event rather than a repeat.
 *
 * A timestamp rather than a flag: a flag could only be cleared from a screen
 * that shows when something has ALREADY failed, so one successful recovery would
 * switch off every later one.
 */
const GUARD_MS = 15_000;

/** "The code isn't there", not "the code went wrong": the app was updated since this tab opened. */
export function isMissingChunk(error: Error): boolean {
  return (
    error.name === "ChunkLoadError" ||
    // The last is Safari's wording for the same thing.
    /Loading chunk [\w-]+ failed|Loading CSS chunk|Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed/i.test(
      error.message ?? "",
    )
  );
}

let heading: { href: string; at: number } | null = null;

/**
 * Where a finished save is going. If the rest of its reply is lost, the page to
 * open again is that one, not the form: a blank form looks like nothing was saved.
 */
export function headFor(href: string) {
  heading = { href, at: Date.now() };
}

function reloadOnce() {
  try {
    const last = Number(sessionStorage.getItem(GUARD_KEY) ?? 0);
    if (Date.now() - last < GUARD_MS) return;
    sessionStorage.setItem(GUARD_KEY, String(Date.now()));
  } catch {
    // Private mode: no way to notice a loop, so leave the reload to the person.
    return;
  }
  if (heading && Date.now() - heading.at < GUARD_MS) window.location.replace(heading.href);
  else window.location.reload();
}

/**
 * For error screens: some failures are nobody's fault and a fresh page is the
 * whole cure. `updated` means this tab's code is gone from the server; `cut`
 * means the connection dropped while a screen was arriving. Rendering again
 * can't help either (React keeps the broken reply), so both reload by
 * themselves, once. Without a connection that waits until there is one.
 */
export function useRecovery(error: Error): "updated" | "offline" | "cut" | null {
  const why = isMissingChunk(error) ? (navigator.onLine ? "updated" : "offline") : isConnectionLost(error) ? "cut" : null;
  useEffect(() => {
    if (!why) return;
    if (navigator.onLine) return reloadOnce();
    window.addEventListener("online", reloadOnce, { once: true });
    return () => window.removeEventListener("online", reloadOnce);
  }, [error, why]);
  return why;
}
