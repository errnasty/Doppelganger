"use client";

import { useState } from "react";
import { SymbolArt } from "@/components/symbols/symbol-art";
import { cn } from "@/lib/utils";

export type BarItem = { name: string; tick: string; value: number; label: string };

/**
 * Amounts per period, one hue. The line above reads out the bar being pointed
 * at or focused, and the latest one (or `resting`) otherwise; every bar is also
 * named for screen readers. `everyTick` names each bar below it, for a few bars.
 */
export function BarChart({
  title,
  bars,
  empty,
  resting = bars.length - 1,
  everyTick = false,
}: {
  title: string;
  bars: BarItem[];
  empty: string;
  resting?: number;
  everyTick?: boolean;
}) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(...bars.map((b) => b.value));
  if (!bars.length || max <= 0) return <p className="text-muted-foreground">{empty}</p>;
  const shown = bars[active ?? resting];
  return (
    <figure aria-label={title} className="m-0 flex flex-col gap-2">
      <p aria-hidden className="flex items-baseline gap-2">
        <span className="font-semibold tabular-nums">{shown.label}</span>
        <span className="text-sm text-muted-foreground">{shown.name}</span>
      </p>
      <div className="relative">
        <ul className="flex h-32 items-end gap-0.5 border-b border-border" onPointerLeave={() => setActive(null)}>
          {bars.map((b, i) => (
            <li key={b.name} className="h-full flex-1">
              <button
                type="button"
                aria-label={`${b.name}: ${b.label}`}
                className="flex h-full w-full items-end justify-center"
                onPointerEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                onClick={() => setActive(i)}
              >
                <span
                  className={cn("w-full max-w-6 origin-bottom rounded-t transition-opacity motion-safe:animate-grow-y", active !== null && active !== i && "opacity-40")}
                  style={{ height: `${(Math.max(0, b.value) / max) * 100}%`, minHeight: b.value > 0 ? 2 : 0, background: "var(--color-accent)" }}
                />
              </button>
            </li>
          ))}
        </ul>
        <SymbolArt art={{ kind: "fill" }} once={`bars-${title}`} className="pointer-events-none absolute inset-0 h-full text-card" />
      </div>
      {everyTick ? (
        <p aria-hidden className="flex gap-0.5 text-center text-xs text-muted-foreground">
          {bars.map((b) => (
            <span key={b.name} className="min-w-0 flex-1">
              {b.tick}
            </span>
          ))}
        </p>
      ) : (
        <p aria-hidden className="flex justify-between text-xs text-muted-foreground">
          <span>{bars[0].tick}</span>
          <span>{bars[bars.length - 1].tick}</span>
        </p>
      )}
    </figure>
  );
}
