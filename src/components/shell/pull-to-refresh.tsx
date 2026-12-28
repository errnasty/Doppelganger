"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BrandMark } from "@/components/shell/brand-mark";
import { SymbolArt, useSymbolArt } from "@/components/symbols/symbol-art";
import { OUTER } from "@/components/shell/brand-shape";
import { toast } from "@/lib/toast";
import { buzz } from "@/lib/ui/motion";
import { reachable } from "@/lib/ui/reachable";
import "./pull-to-refresh.css";

/** How far the badge comes down before letting go refreshes, and how much further it gives. */
const ENOUGH_PX = 64;
const MOST_PX = 88;
/** It follows at half the finger's speed, as something being stretched does. */
const GIVE = 0.5;
/** Nobody pulls by accident until this far. */
const MEANT_PX = 8;

/** Things that use a drag themselves, or where someone is in the middle of something. */
const BUSY = "input, textarea, select, [contenteditable=true], [role=dialog], [role=slider], [data-leaving], [data-no-pull]";

/** The box that a pull here would move, when it and everything in it is at its top. */
function boxAtTop(target: EventTarget | null): Element | null {
  if (!(target instanceof Element) || target.closest(BUSY)) return null;
  for (let el: Element | null = target; el; el = el.parentElement) {
    if (el.scrollTop > 0) return null;
    if (el.matches("[data-scroller]")) return el;
  }
  return null;
}

/**
 * On a touch screen, pulling a page down from its top asks for its latest. The
 * logo's outline is drawn as far as it's pulled, and its inner triangle is there
 * once that's far enough. With symbol art it gathers out of loose symbols
 * instead. Everyone else has the browser's own button.
 */
export function PullToRefresh() {
  const router = useRouter();
  const badge = useRef<HTMLDivElement>(null);
  const [asking, setAsking] = useState(false);
  const symbols = useSymbolArt();
  // The drawing isn't fetched before someone touches the page.
  const [touched, setTouched] = useState(false);
  const [drawing, startDrawing] = useTransition();
  const busy = asking || drawing;
  const isBusy = useRef(false);

  useEffect(() => {
    isBusy.current = busy;
    if (!busy) badge.current?.style.setProperty("--pull", "0");
  }, [busy]);

  useEffect(() => {
    const page = badge.current!.parentElement!;
    let from: { x: number; y: number; box: Element } | null = null;
    let meant = false;
    let down = 0;

    const show = (px: number) => {
      down = px;
      badge.current?.style.setProperty("--pull", String(px / ENOUGH_PX));
      badge.current?.toggleAttribute("data-held", from !== null);
      const enough = px >= ENOUGH_PX;
      if (badge.current?.hasAttribute("data-enough") !== enough) {
        badge.current?.toggleAttribute("data-enough", enough);
        if (enough) buzz();
      }
    };
    const start = (e: TouchEvent) => {
      setTouched(true);
      const box = e.touches.length === 1 && !isBusy.current ? boxAtTop(e.target) : null;
      from = box && { x: e.touches[0].clientX, y: e.touches[0].clientY, box };
      meant = false;
    };
    const leave = () => {
      from = null;
      if (down) show(0);
    };
    const move = (e: TouchEvent) => {
      if (!from) return;
      const x = Math.abs(e.touches[0].clientX - from.x);
      const y = e.touches[0].clientY - from.y;
      // Sideways, upwards or a second finger is something else.
      if (e.touches.length > 1 || from.box.scrollTop > 0 || (!meant && (y < -MEANT_PX || (x > MEANT_PX && x > y)))) return leave();
      if (y > MEANT_PX) meant = true;
      if (meant) show(Math.min(MOST_PX, Math.max(0, y - MEANT_PX) * GIVE));
    };
    const end = async () => {
      const enough = from !== null && down >= ENOUGH_PX;
      if (!enough) return leave();
      from = null;
      show(ENOUGH_PX);
      setAsking(true);
      if (await reachable()) startDrawing(() => router.refresh());
      else toast("No connection right now", { description: "Pull down again in a moment." });
      setAsking(false);
      badge.current?.removeAttribute("data-enough");
      down = 0;
    };
    page.addEventListener("touchstart", start, { passive: true });
    page.addEventListener("touchmove", move, { passive: true });
    page.addEventListener("touchend", end);
    page.addEventListener("touchcancel", leave);
    return () => {
      page.removeEventListener("touchstart", start);
      page.removeEventListener("touchmove", move);
      page.removeEventListener("touchend", end);
      page.removeEventListener("touchcancel", leave);
    };
  }, [router]);

  return (
    <div ref={badge} data-pull data-busy={busy || undefined} className="pull-badge lg:hidden">
      <span role="status" className="sr-only">
        {busy ? "Refreshing" : ""}
      </span>
      {symbols ? (
        touched && <SymbolArt art={{ kind: "pull" }} className="h-16 !w-[4.5rem]" />
      ) : (
        <>
          <svg aria-hidden viewBox="4 7 92 83" fill="none" strokeLinejoin="round" className="col-start-1 row-start-1 h-5 w-auto">
            <path d={OUTER} pathLength={1} stroke="currentColor" strokeWidth={7} className="pull-outline" />
          </svg>
          <BrandMark className="pull-inner col-start-1 row-start-1 h-5 w-auto" />
        </>
      )}
    </div>
  );
}
