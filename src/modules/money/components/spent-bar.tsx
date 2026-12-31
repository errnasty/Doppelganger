"use client";

import { useRef } from "react";
import { SymbolArt } from "@/components/symbols/symbol-art";
import { useMovesFrom } from "@/components/use-moves-from";

/** One category's bar, `share` of the longest there could be. It moves from what it was when last on screen. */
export function SpentBar({ name, share, colour = "var(--color-accent)" }: { name: string; share: number; colour?: string }) {
  const bar = useRef<HTMLDivElement>(null);
  useMovesFrom(bar, name, share, (before) => ({ transform: `scaleX(${share ? before / share : 1})` }));
  return (
    <>
      <div
        ref={bar}
        className="h-full origin-left rounded-r-sm motion-safe:animate-grow-x"
        style={{ width: `${share * 100}%`, background: colour }}
      />
      <SymbolArt art={{ kind: "fill" }} once={name} className="absolute inset-y-0 left-0 h-full text-card" style={{ width: `${share * 100}%` }} />
    </>
  );
}
