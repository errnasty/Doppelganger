"use client";

import { useState } from "react";
import { Link } from "@astryxdesign/core/Link";
import { SymbolArt } from "@/components/symbols/symbol-art";
import { cn } from "@/lib/utils";
import { Amount, useAmounts } from "./amounts";

export type DailyBar = {
  day: string;
  /** Read out for the bar: "Friday 18 December". */
  name: string;
  tick: string;
  value: number;
  amount: string;
  note: string;
  /** Said in place of the note while amounts are hidden, if the note has one. */
  privateNote?: string;
};

/**
 * One amount a day, up or down from zero. The figure above is the latest day,
 * or the bar being pointed at or focused.
 */
export function DailyChart({ title, href, bars, line }: { title: string; href: string; bars: DailyBar[]; line?: number }) {
  const { shown } = useAmounts();
  const [active, setActive] = useState<number | null>(null);
  const at = Math.min(active ?? bars.length - 1, bars.length - 1);
  const bar = bars[at];
  const top = Math.max(0, line ?? 0, ...bars.map((b) => b.value));
  const low = Math.min(0, ...bars.map((b) => b.value));
  const share = (n: number) => `${(n / (top - low || 1)) * 100}%`;
  return (
    <figure aria-label={title} className="m-0 flex min-w-0 flex-col">
      <Link href={href} color="inherit">
        {title}
      </Link>
      <p className="editorial-display truncate text-2xl leading-tight tabular-nums">
        {active === null ? <Amount name={`daily-${title}`}>{bar.amount}</Amount> : <Amount>{bar.amount}</Amount>}
      </p>
      <p className="min-h-10 text-sm text-muted-foreground">{shown ? bar.note : (bar.privateNote ?? bar.note)}</p>
      <div className="relative mt-2 h-20" onPointerLeave={() => setActive(null)}>
        <ul className="flex h-full gap-1">
          {bars.map((b, i) => (
            <li key={b.day} className="h-full min-w-0 flex-1">
              <button
                type="button"
                aria-label={`${b.name}: ${shown ? b.amount : "amount hidden"}`}
                className="relative block h-full w-full rounded-sm"
                onPointerEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                onClick={() => setActive(i)}
              >
                <span
                  className={cn(
                    "absolute inset-x-0 mx-auto max-w-6 transition-colors motion-safe:animate-grow-y",
                    b.value < 0 ? "origin-top rounded-b" : "origin-bottom rounded-t",
                    i === at ? "bg-brand" : "bg-foreground/60",
                  )}
                  style={{
                    top: share(top - Math.max(b.value, 0)),
                    height: share(Math.abs(b.value)),
                    minHeight: b.value ? 2 : 0,
                    animationDelay: `calc(var(--bars-wait, 0s) + ${i * 30}ms)`,
                    animationFillMode: "backwards",
                  }}
                />
              </button>
            </li>
          ))}
        </ul>
        <SymbolArt art={{ kind: "fill" }} once={`daily-${title}`} className="pointer-events-none absolute inset-0 h-full text-card" />
        <span aria-hidden className="pointer-events-none absolute inset-x-0 h-px bg-border" style={{ top: share(top) }} />
        {line !== undefined && line > 0 && (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-0 border-t border-dashed border-foreground/70"
            style={{ top: share(top - line) }}
          />
        )}
      </div>
      <p aria-hidden className="mt-1.5 flex gap-1 text-center text-xs text-muted-foreground">
        {bars.map((b, i) => (
          <span key={b.day} className={cn("flex-1", i === at && "font-semibold text-foreground")}>
            {b.tick}
          </span>
        ))}
      </p>
    </figure>
  );
}
