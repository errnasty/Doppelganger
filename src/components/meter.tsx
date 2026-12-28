"use client";

import { useRef } from "react";
import { SymbolArt } from "@/components/symbols/symbol-art";
import { useMovesFrom } from "@/components/use-moves-from";
import "./meter.css";

const at = (value: number) => `translateX(${value - 100}%)`;

/**
 * A value from 0 to 100 as a bar. It grows from the left the first time it is
 * shown. With a `name`, its own across the app, it slides from what it was when
 * last on screen. Only `transform` moves, so it costs no layout. With symbol
 * art, symbols run through it the first time it fills, and what is left to go
 * is dotted (meter.css).
 */
export function Meter({ label, value, colour, thick = false, name }: { label: string; value: number; colour: string; thick?: boolean; name?: string }) {
  const bar = useRef<HTMLDivElement>(null);
  useMovesFrom(bar, name, value, (before) => ({ transform: at(before) }));
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value)}
      className={`meter ${thick ? "h-2" : "h-1.5"} relative overflow-hidden rounded-full bg-foreground/10`}
    >
      <div ref={bar} className={`h-full rounded-full motion-safe:animate-meter ${name ? "" : "transition-transform duration-500 ease-settle"}`} style={{ transform: at(value), background: colour }} />
      <SymbolArt art={{ kind: "fill" }} once={`meter-${name ?? label}`} className="absolute inset-y-0 left-0 h-full text-card" style={{ width: `${value}%` }} />
    </div>
  );
}
