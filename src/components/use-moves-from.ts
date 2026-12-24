"use client";

import { useLayoutEffect, type RefObject } from "react";
import { isStill, SETTLE } from "@/lib/ui/motion";
import { lastSeen } from "@/lib/ui/seen";

/** Moves `el` from how it looked when `name` was last on screen (`look`), if its value was another then. */
export function useMovesFrom(el: RefObject<HTMLElement | null>, name: string | undefined, value: number, look: (before: number) => Keyframe) {
  useLayoutEffect(() => {
    const before = name && lastSeen(name, value);
    if (typeof before !== "number" || isStill()) return;
    // In step with a figure rolling over (roll.css), after a page has slid in.
    el.current?.animate([look(before), {}], { duration: 500, delay: 320, easing: SETTLE, fill: "backwards" });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `look` only says how
  }, [el, name, value]);
}
