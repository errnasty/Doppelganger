"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { directionOf } from "@/components/shell/nav";
import { usePreferences } from "@/lib/preferences/react";

/**
 * Replays a short fade/rise each time the pathname changes, so section
 * switches (now served instantly from the prefetched router cache) read as a
 * deliberate transition instead of an abrupt content swap. Keyed by pathname
 * only: search-param navigations (study tabs, directory folders/filters)
 * re-render in place with no remount and no replay.
 *
 * On mobile (<lg), switching tabs or sections and going into or back out of a
 * screen slide in from the side the user is heading toward; desktop always
 * keeps the fade/rise.
 *
 * Motion prefs: `motion-safe:` skips the animation for OS-level
 * prefers-reduced-motion; the in-app Settings toggle collapses it via
 * `html[data-reduce-motion="true"]` in globals.css.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { tabOrder } = usePreferences("layout");
  // "Adjust state during render" pattern: remembers where this navigation came
  // from. Lives in PageTransition itself (not the keyed div), so it survives
  // the per-pathname remount of the children.
  const [nav, setNav] = useState<{ from: string | null; to: string }>({
    from: null,
    to: pathname,
  });
  if (nav.to !== pathname) setNav({ from: nav.to, to: pathname });
  const from = nav.to === pathname ? nav.from : nav.to;

  const mobileAnim = {
    forward: "max-lg:motion-safe:animate-page-in-left",
    back: "max-lg:motion-safe:animate-page-in-right",
    none: "max-lg:motion-safe:animate-page-in",
  }[from === null ? "none" : directionOf(from, pathname, tabOrder)];

  return (
    <div
      key={pathname}
      className={`page-frame h-full min-w-0 w-full overflow-hidden lg:motion-safe:animate-page-in ${mobileAnim}`}
    >
      {children}
    </div>
  );
}
