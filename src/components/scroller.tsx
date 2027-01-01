"use client";

import { useLayoutEffect, useRef } from "react";
import { isScreen } from "@/components/shell/nav";
import { cn } from "@/lib/utils";

/** How far down each tab and section was, while the app is open. */
const places = new Map<string, number>();

/**
 * What scrolls on a screen. The tabs and their sections open where they were
 * left; anything deeper starts at its top. What waits for an answer, marked
 * `data-open-here`, comes before both. CSS does the same before the app starts.
 */
export function Scroller({
  children,
  className,
  loading = false,
  beside = false,
}: {
  children: React.ReactNode;
  className?: string;
  loading?: boolean;
  /** Beside the screen's own list, which is the one to remember. */
  beside?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || loading || beside || !isScreen(location.pathname)) return;
    // With its search: a list filtered another way is another place.
    const here = location.pathname + location.search;
    const remember = () => void places.set(here, el.scrollTop);
    const left = places.get(here);
    const first = el.querySelector("[data-open-here]");
    if (first) el.scrollTop += first.getBoundingClientRect().top - el.getBoundingClientRect().top - parseFloat(getComputedStyle(first).scrollMarginTop);
    else if (left !== undefined) el.scrollTop = left;
    // Someone may have scrolled already, while the app was still starting.
    else if (el.scrollTop > 0) remember();
    el.addEventListener("scroll", remember, { passive: true });
    return () => el.removeEventListener("scroll", remember);
  }, [loading, beside]);
  return (
    <div ref={ref} data-scroller data-skeleton={loading || undefined} className={cn("h-full overflow-y-auto max-lg:overscroll-y-none", className)}>
      {children}
    </div>
  );
}
