"use client";

import { ownStorage } from "@/lib/settings";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Tracks which sections of the Daily Brief were actually READ.
 *
 * Not "rendered", and not "scrolled past": both are satisfied by flicking to
 * the bottom of the page. A section counts when it has been substantially
 * visible for a while, meaning more than half of it on screen (or, for sections
 * taller than the viewport, most of the screen filled by it) continuously for
 * DWELL_MS. Scrolling away resets the timer.
 */

/** Continuous visible time before a section counts as read. */
export const DWELL_MS = 3000;

/** Fraction of a section on screen that counts as "looking at it". */
const VISIBLE_RATIO = 0.5;

/**
 * Where a day's reading state is cached. Keyed by day rather than by plan, so
 * navigating away and back restores what was read.
 */
const CACHE_KEY = "brief.reading.v1";

/** Local calendar day, matching how the reader experiences "today's brief". */
function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function loadCache(): string[] {
  try {
    const raw = ownStorage.getItem(CACHE_KEY);
    const parsed = raw ? (JSON.parse(raw) as { day?: string; readKeys?: string[] }) : null;
    // Yesterday's cache describes yesterday's brief.
    return parsed?.day === todayKey() && Array.isArray(parsed.readKeys) ? parsed.readKeys : [];
  } catch {
    return [];
  }
}

function saveCache(readKeys: string[]): void {
  try {
    ownStorage.setItem(CACHE_KEY, JSON.stringify({ day: todayKey(), readKeys }));
  } catch {
    // Quota or private mode. The state is only a convenience.
  }
}

export type BriefReading = {
  /** Section keys the reader has actually read. */
  readKeys: Set<string>;
  /** Attach to each section element. */
  register: (key: string) => (el: HTMLElement | null) => (() => void) | undefined;
};

export function useBriefReading(opts: {
  /** Whether a section has finished streaming; an empty one isn't readable. */
  isReadable: (key: string) => boolean;
  /** Disables tracking entirely (e.g. while the brief is still being planned). */
  enabled: boolean;
}): BriefReading {
  const { isReadable, enabled } = opts;
  const [readKeys, setReadKeys] = useState<Set<string>>(new Set());
  const [hydrated, setHydrated] = useState(false);

  // Refs, not state: the observer callback must see current values without
  // being torn down and rebuilt on every scroll tick.
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const read = useRef(new Set<string>());
  const readableRef = useRef(isReadable);
  readableRef.current = isReadable;

  useEffect(() => {
    const cached = loadCache();
    read.current = new Set(cached);
    setReadKeys(new Set(cached));
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) saveCache([...readKeys]);
  }, [hydrated, readKeys]);

  const register = useCallback(
    (key: string) => (el: HTMLElement | null) => {
      if (!el || !enabled || typeof IntersectionObserver === "undefined") return;

      const cancel = () => {
        const pending = timers.current.get(key);
        if (!pending) return;
        clearTimeout(pending);
        timers.current.delete(key);
      };
      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            // A section taller than the viewport can never reach a 0.5 ratio,
            // so filling most of the screen counts too.
            const viewportFilled =
              entry.rootBounds && entry.rootBounds.height > 0
                ? entry.intersectionRect.height / entry.rootBounds.height
                : 0;
            const looking =
              entry.isIntersecting &&
              (entry.intersectionRatio >= VISIBLE_RATIO || viewportFilled >= 0.6);

            if (!looking || read.current.has(key) || !readableRef.current(key)) {
              cancel();
            } else if (!timers.current.has(key)) {
              timers.current.set(
                key,
                setTimeout(() => {
                  timers.current.delete(key);
                  read.current.add(key);
                  setReadKeys(new Set(read.current));
                }, DWELL_MS),
              );
            }
          }
        },
        { threshold: [0, VISIBLE_RATIO, 1] },
      );
      observer.observe(el);
      // React 19 ref cleanup: without it a re-plan leaves one live observer per
      // section per generation. Also clears the dwell timer on unmount.
      return () => {
        observer.disconnect();
        cancel();
      };
    },
    [enabled],
  );

  return { readKeys, register };
}
