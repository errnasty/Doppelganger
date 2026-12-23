"use client";

import { useLayoutEffect, useRef } from "react";
import { isScreen } from "@/components/shell/nav";
import { cn } from "@/lib/utils";

/** How far down each tab and section was, while the app is open. */
const places = new Map<string, number>();

/**
 * What scrolls on a screen. The tabs and their sections open where they were
 * left; anything deeper starts at its top.
 */
export function Scroller({ children, className, loading = false }: { children: React.ReactNode; className?: string; loading?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || loading || !isScreen(location.pathname)) return;
    // With its search: a list filtered another way is another place.
    const here = location.pathname + location.search;
    el.scrollTop = places.get(here) ?? 0;
    const remember = () => void places.set(here, el.scrollTop);
    el.addEventListener("scroll", remember, { passive: true });
    return () => el.removeEventListener("scroll", remember);
  }, [loading]);
  return (
    <div ref={ref} data-scroller data-skeleton={loading || undefined} className={cn("h-full overflow-y-auto", className)}>
      {children}
    </div>
  );
}
