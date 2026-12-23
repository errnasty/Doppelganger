"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

export type WeekItem = {
  name: string;
  total: string;
  detail: string;
  /** One for each row. */
  values: number[];
};

/**
 * Weeks side by side, a row of bars for each kind of thing done in them. All
 * the rows share one scale. The line above reads out the week pointed at, or
 * the latest; a screen reader gets the same as a table.
 */
export function WeekRows({ title, rows, weeks }: { title: string; rows: string[]; weeks: WeekItem[] }) {
  const last = weeks.length - 1;
  const [active, setActive] = useState<number | null>(null);
  const shown = weeks[active ?? last];
  const max = Math.max(...weeks.flatMap((w) => w.values));

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") return setActive(null);
    const step = { ArrowLeft: -1, ArrowRight: 1, Home: -weeks.length, End: weeks.length }[e.key];
    if (!step) return;
    e.preventDefault();
    setActive((i) => Math.min(last, Math.max(0, (i ?? last) + step)));
  }

  function onPointer(e: React.PointerEvent) {
    const box = e.currentTarget.getBoundingClientRect();
    setActive(Math.min(last, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * weeks.length))));
  }

  return (
    <figure className="m-0 flex min-w-0 flex-col gap-3">
      <p role="status" className="flex min-h-11 flex-col">
        <span className="flex items-baseline gap-2">
          <span className="text-lg font-semibold tabular-nums">{shown.total}</span>
          <span className="text-sm text-muted-foreground">{shown.name}</span>
        </span>
        <span className="text-sm text-muted-foreground">{shown.detail || "Nothing recorded"}</span>
      </p>
      <div
        role="group"
        tabIndex={0}
        aria-label={`${title}. Use the arrow keys to read each week.`}
        className="flex touch-pan-y flex-col gap-3 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onPointerMove={onPointer}
        onPointerDown={onPointer}
        onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
        onBlur={() => setActive(null)}
        onKeyDown={onKeyDown}
      >
        {rows.map((row, r) => (
          <div key={row} aria-hidden className="flex flex-col gap-1">
            <span className="text-sm">{row}</span>
            <span className="flex h-12 items-end border-b border-border">
              {weeks.map((w, i) => (
                <span key={w.name} className="flex h-full flex-1 items-end justify-center px-px">
                  <span
                    className={cn(
                      "w-full max-w-8 origin-bottom rounded-t-sm transition-opacity motion-safe:animate-grow-y",
                      active !== null && active !== i && "opacity-40",
                    )}
                    style={{ height: `${(w.values[r] / max) * 100}%`, minHeight: w.values[r] > 0 ? 2 : 0, background: "var(--color-accent)" }}
                  />
                </span>
              ))}
            </span>
          </div>
        ))}
        <span aria-hidden className="flex justify-between text-xs text-muted-foreground">
          <span>{weeks[0].name}</span>
          <span>{weeks[last].name}</span>
        </span>
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">Week</th>
            <th scope="col">Time</th>
            <th scope="col">Made up of</th>
          </tr>
        </thead>
        <tbody>
          {weeks.map((w) => (
            <tr key={w.name}>
              <td>{w.name}</td>
              <td>{w.total}</td>
              <td>{w.detail}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
