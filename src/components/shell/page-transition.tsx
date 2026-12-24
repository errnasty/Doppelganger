"use client";

import { Component, useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { directionOf, isBelow, tabFor } from "@/components/shell/nav";
import { noteLeaving, slideAcross, type Leaving } from "@/components/shell/page-slide";
import { colourFor } from "@/components/shell/tab-colour";
import { usePreferences } from "@/lib/preferences/react";
import { isStill, SETTLE } from "@/lib/ui/motion";

/** The row last tapped, until the page it leads to is there. */
let tapped: { to: string; row: Box } | null = null;
/** The phone's own back gesture has already moved the pages. */
let movedByPhone = false;
/** Pages that grew out of a row, and the list each shrinks back into. */
const grown = new Map<string, string>();

type Box = Pick<DOMRect, "left" | "top" | "width" | "height">;
type Way = "forward" | "back" | "none" | "grow" | "shrink";

const boxOf = (link: Element): Box => (link.closest("li, .astryx-card") ?? link).getBoundingClientRect();

/**
 * Replays a short fade/rise each time the pathname changes, so section
 * switches (now served instantly from the prefetched router cache) read as a
 * deliberate transition instead of an abrupt content swap. Keyed by pathname
 * only: search-param navigations (study tabs, directory folders/filters)
 * re-render in place with no remount and no replay.
 *
 * On mobile (<lg), switching tabs or sections and going into or back out of a
 * screen slide both pages across, side by side, the way the user is heading;
 * desktop always keeps the fade/rise. A row of a list instead grows into its own page, and
 * the page shrinks back into the row.
 *
 * Motion prefs: `motion-safe:` skips the animation for OS-level
 * prefers-reduced-motion; the in-app Settings toggle collapses it via
 * `html[data-reduce-motion="true"]` in globals.css.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { tabOrder } = usePreferences("layout");
  const frame = useRef<HTMLDivElement>(null);
  // "Adjust state during render" pattern: remembers where this navigation came
  // from. Lives in PageTransition itself (not the keyed div), so it survives
  // the per-pathname remount of the children.
  const [nav, setNav] = useState<{ to: string; way: Way }>({ to: pathname, way: "none" });
  let { way } = nav;
  if (nav.to !== pathname) {
    way = directionOf(nav.to, pathname, tabOrder);
    if (tapped?.to === pathname && isBelow(pathname, nav.to)) way = "grow";
    else if (grown.get(nav.to) === pathname) way = "shrink";
    setNav({ to: pathname, way });
  }

  useEffect(() => {
    const note = (e: MouseEvent) => {
      const link = e.target instanceof Element && e.target.closest<HTMLAnchorElement>("#content :is(li, .astryx-card) a[href]");
      tapped = link ? { to: new URL(link.href).pathname, row: boxOf(link) } : null;
    };
    const gesture = (e: PopStateEvent) => void (movedByPhone = e.hasUAVisualTransition);
    // Before anything on the page can act on it.
    document.addEventListener("click", note, true);
    window.addEventListener("popstate", gesture);
    return () => {
      document.removeEventListener("click", note, true);
      window.removeEventListener("popstate", gesture);
    };
  }, []);

  const last = useRef(pathname);
  useLayoutEffect(() => {
    const from = last.current;
    last.current = pathname;
    const el = frame.current;
    if (from === pathname || !el) return;
    if (way === "grow" && tapped) {
      grown.set(pathname, from);
      stretch(el, tapped.row, "out");
    } else if (way === "shrink") {
      const link = el.querySelector(`:is(li, .astryx-card) a[href^="${CSS.escape(from)}"]`);
      if (link) stretch(el, boxOf(link), "in");
    }
    if (way !== "grow") tapped = null;
  }, [pathname, way]);

  const mobileAnim = {
    // Phones slide instead (page-slide.ts).
    forward: "lg:motion-safe:animate-page-in",
    back: "lg:motion-safe:animate-page-in",
    none: "motion-safe:animate-page-in",
    // What it holds comes in once the card is open.
    grow: "motion-safe:animate-appear-late",
    shrink: "motion-safe:animate-appear",
  }[way];

  return (
    <Slide pathname={pathname} way={way} frame={frame}>
      <div key={pathname} ref={frame} className={`page-frame h-full min-w-0 w-full overflow-hidden ${mobileAnim}`}>
        {children}
      </div>
    </Slide>
  );
}

type SlideProps = { pathname: string; way: Way; frame: React.RefObject<HTMLDivElement | null>; children: React.ReactNode };

/** A class, as only a class is told just before the old page goes. */
class Slide extends Component<SlideProps> {
  getSnapshotBeforeUpdate(prev: SlideProps): Leaving | null {
    const { pathname, way, frame } = this.props;
    if (prev.pathname === pathname) return null;
    const slides = (way === "forward" || way === "back") && !movedByPhone && !isStill() && !matchMedia("(min-width: 1024px)").matches;
    const leaving = slides && frame.current ? noteLeaving(frame.current, prev.pathname) : null;
    movedByPhone = false;
    colourFor(tabFor(pathname)?.id ?? "");
    return leaving;
  }

  componentDidUpdate(_: SlideProps, __: unknown, leaving: Leaving | null) {
    const { way, frame } = this.props;
    if (leaving && frame.current && (way === "forward" || way === "back")) slideAcross(leaving, frame.current, way);
  }

  render() {
    return this.props.children;
  }
}

/** An empty card between a row's place and the whole page: only it moves, so it costs the page nothing. */
function stretch(page: HTMLElement, row: Box, way: "out" | "in") {
  if (isStill()) return;
  const full = page.getBoundingClientRect();
  // A row out of sight has no place to come from.
  if (!row.width || row.top > full.bottom || row.top + row.height < full.top) return;
  const card = document.createElement("div");
  card.className = "pointer-events-none fixed z-30 rounded-lg border border-border bg-card shadow-sm";
  Object.assign(card.style, {
    left: `${full.left}px`,
    top: `${full.top}px`,
    width: `${full.width}px`,
    height: `${full.height}px`,
    transformOrigin: "0 0",
  });
  const small = `translate(${row.left - full.left}px, ${row.top - full.top}px) scale(${row.width / full.width}, ${row.height / full.height})`;
  const steps: Keyframe[] =
    way === "out"
      ? [{ transform: small, opacity: 1 }, { transform: "none", opacity: 1, offset: 0.6 }, { transform: "none", opacity: 0 }]
      : [{ transform: "none", opacity: 0.9 }, { transform: small, opacity: 0.9, offset: 0.75 }, { transform: small, opacity: 0 }];
  document.body.append(card);
  card
    .animate(steps, { duration: way === "out" ? 340 : 300, easing: SETTLE })
    .finished.catch(() => {})
    .finally(() => card.remove());
}
