"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { isStill } from "@/lib/ui/motion";

const settle = (t: number) => 1 - (1 - t) ** 4;

/**
 * Numbers on their way to `to`, or null when they are there. `sign` says when
 * they are new numbers, and not the same ones worked out again. `from` is where
 * to start the first time, if anywhere.
 */
export function useTween(to: number[], sign: string, from: number[] | null = null, ms = 420): number[] | null {
  const [now, setNow] = useState<number[] | null>(null);
  const last = useRef<{ sign: string | null; at: number[] | null }>({ sign: null, at: from });
  useLayoutEffect(() => {
    const start = last.current.at;
    const same = last.current.sign === sign;
    last.current = { sign, at: to };
    if (same || !start || start.length !== to.length || start.every((n, i) => n === to[i]) || isStill()) return;
    const began = performance.now();
    let frame = 0;
    const step = (time: number) => {
      const t = Math.min(1, Math.max(0, (time - began) / ms));
      const at = to.map((n, i) => start[i] + (n - start[i]) * settle(t));
      last.current.at = t < 1 ? at : to;
      setNow(t < 1 ? at : null);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    // Where it was, before the new numbers are painted.
    step(began);
    return () => {
      cancelAnimationFrame(frame);
      setNow(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `sign` stands for `to`
  }, [sign]);
  return now;
}
