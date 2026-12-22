"use client";

import { useEffect, useRef } from "react";
import { ActiveClock } from "./active-clock";

/**
 * An ActiveClock for as long as `key` stays the same (null = not counting).
 * `onEnd` runs with the closing clock when the key changes or the component
 * unmounts, and `onPause` whenever the page is hidden: on a phone that may be
 * the last code that runs.
 */
export function useActiveClock(
  key: string | null,
  handlers: { onPause?: (clock: ActiveClock) => void; onEnd?: (clock: ActiveClock) => void } = {},
) {
  const clockRef = useRef<ActiveClock | null>(null);
  const handlersRef = useRef(handlers);
  useEffect(() => {
    handlersRef.current = handlers;
  });

  useEffect(() => {
    if (key === null) return;
    const clock = new ActiveClock(Date.now(), document.visibilityState === "visible");
    clockRef.current = clock;
    // The handlers as they were for THIS key: by the time cleanup runs, the ref
    // already belongs to the next one.
    const { onPause, onEnd } = handlersRef.current;

    const active = () => clock.activity(Date.now());
    const visibility = () => {
      const visible = document.visibilityState === "visible";
      clock.setVisible(Date.now(), visible);
      if (!visible) onPause?.(clock);
    };
    const pagehide = () => onPause?.(clock);

    // Capture: scrolling happens inside nested panes, and scroll doesn't bubble.
    const opts = { capture: true, passive: true } as const;
    window.addEventListener("scroll", active, opts);
    window.addEventListener("pointerdown", active, opts);
    window.addEventListener("keydown", active, opts);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", pagehide);
    return () => {
      window.removeEventListener("scroll", active, opts);
      window.removeEventListener("pointerdown", active, opts);
      window.removeEventListener("keydown", active, opts);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", pagehide);
      onEnd?.(clock);
      if (clockRef.current === clock) clockRef.current = null;
    };
  }, [key]);

  return clockRef;
}
