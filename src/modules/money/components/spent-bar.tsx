"use client";

import { useRef } from "react";
import { useMovesFrom } from "@/components/use-moves-from";

/** One category's bar, `share` of the longest there could be. It moves from what it was when last on screen. */
export function SpentBar({ name, share }: { name: string; share: number }) {
  const bar = useRef<HTMLDivElement>(null);
  useMovesFrom(bar, name, share, (before) => ({ transform: `scaleX(${share ? before / share : 1})` }));
  return (
    <div
      ref={bar}
      className="h-full origin-left rounded-r-sm motion-safe:animate-grow-x"
      style={{ width: `${share * 100}%`, background: "var(--color-accent)" }}
    />
  );
}
