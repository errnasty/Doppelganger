"use client";

import { startTransition, useCallback, useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import { menuTabs } from "@/components/shell/menu";
import { isScreen, isTabScreen, type TabId } from "@/components/shell/nav";
import { usePreferences } from "@/lib/preferences/react";

/** What a tab shows may be this old before it's asked again. */
const OLD_MS = 60_000;
/** After the screen has slid in. */
const SETTLE_MS = 400;
/** Between one tab and the next, so that a tap in between isn't kept waiting. */
const STEP_MS = 120;

/** Someone is typing or choosing: not the moment to draw the screen again. */
const isBusy = () =>
  Boolean(document.activeElement?.matches("input, textarea, select, [contenteditable=true]")) ||
  // A closed menu stays in the page without taking up any of it.
  [...document.querySelectorAll("dialog[open], [role=dialog], [role=alertdialog], [role=menu], [role=listbox]")].some((el) => el.getClientRects().length > 0);

/** Drawing again without a connection would throw the screen away for an error page. */
const reachable = () =>
  fetch("/api/health", { cache: "no-store", signal: AbortSignal.timeout(4000) }).then(
    (res) => res.ok,
    () => false,
  );

/**
 * Makes the tabs open at once, and with today's figures.
 *
 * Next keeps each tab ready after fetching it, but throws all of them away
 * whenever something is saved, and otherwise shows the same copy for an hour.
 * So this fetches them again after a save. And a tab opened from an older copy
 * shows that first, then is drawn again in place with the latest; the same when
 * the app comes back to the front.
 *
 * `drawnAt` is when the server drew the frame. That happens exactly when Next
 * throws its copies away, so no copy is older than that.
 */
export function KeepWarm({ hidden, drawnAt }: { hidden: TabId[]; drawnAt: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const layout = usePreferences("layout");
  const since = useRef(0);
  const asking = useRef(false);

  const tabs = menuTabs(layout, hidden)
    .map((t) => t.href)
    .join();

  const catchUp = useCallback(async () => {
    if (asking.current || Date.now() - since.current < OLD_MS || isBusy()) return;
    asking.current = true;
    const here = location.pathname;
    const up = await reachable();
    asking.current = false;
    if (up && location.pathname === here && !isBusy()) startTransition(() => router.refresh());
  }, [router]);

  // Drawn anew, so every copy is gone.
  useEffect(() => {
    since.current = Date.now();
  }, [drawnAt]);

  // The tab just left has no copy after a save either.
  useEffect(() => {
    const timers = tabs
      .split(",")
      .filter((href) => href !== pathname)
      .map((href, i) => setTimeout(() => navigator.onLine && router.prefetch(href, { kind: PrefetchKind.FULL }), SETTLE_MS + i * STEP_MS));
    return () => timers.forEach(clearTimeout);
  }, [drawnAt, pathname, tabs, router]);

  useEffect(() => {
    // A list that was opened some particular way is left alone, and so is a conversation.
    if (!isScreen(pathname) || pathname === "/ask" || (location.search && !isTabScreen(pathname))) return;
    const timer = setTimeout(catchUp, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [pathname, catchUp]);

  // Back in the app, or back online. Only screens that are looked at, not worked in.
  useEffect(() => {
    const back = () => {
      if (document.visibilityState === "visible" && navigator.onLine && isTabScreen(location.pathname)) void catchUp();
    };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("pageshow", back);
    window.addEventListener("online", back);
    return () => {
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("pageshow", back);
      window.removeEventListener("online", back);
    };
  }, [catchUp]);

  return null;
}
