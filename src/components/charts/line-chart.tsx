"use client";

import { useEffect, useRef, useState } from "react";
import { niceTicks } from "@/components/charts/scale";

export type ChartPoint = { date: string; value: number; label?: string };

const HEIGHT = 160;
const PAD = { top: 10, right: 12, bottom: 22, left: 44 };
const dayOf = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;
const shortDate = (iso: string, withYear = false) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });

/**
 * One series over time. A crosshair follows the pointer or the arrow keys, and
 * the same numbers are available as a table to a screen reader.
 *
 * `label` on a point is how its value reads; the axis uses plain round numbers.
 */
export function LineChart({
  title,
  points,
  colour = "var(--color-accent)",
  includeZero = false,
  range,
}: {
  title: string;
  points: ChartPoint[];
  colour?: string;
  includeZero?: boolean;
  /** Fixes the axis, for a score that always runs 0–100. */
  range?: [number, number];
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  if (points.length === 0) return null;

  const read = (p: ChartPoint) => p.label ?? p.value.toLocaleString("en-GB");
  const values = points.map((p) => p.value);
  const low = range?.[0] ?? Math.min(...values, ...(includeZero ? [0] : []));
  const high = range?.[1] ?? Math.max(...values, ...(includeZero ? [0] : []));
  const ticks = range ? [low, (low + high) / 2, high] : niceTicks(low, high);
  const [min, max] = [ticks[0], ticks[ticks.length - 1]];
  const first = dayOf(points[0].date);
  const span = Math.max(1, dayOf(points[points.length - 1].date) - first);
  const inner = Math.max(1, width - PAD.left - PAD.right);
  const x = (p: ChartPoint) => PAD.left + ((dayOf(p.date) - first) / span) * inner;
  const y = (v: number) => PAD.top + (1 - (v - min) / (max - min)) * (HEIGHT - PAD.top - PAD.bottom);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(p).toFixed(1)},${y(p.value).toFixed(1)}`).join("");
  const shown = active === null ? null : points[Math.min(active, points.length - 1)];

  function nearest(clientX: number) {
    const left = box.current?.getBoundingClientRect().left ?? 0;
    const at = clientX - left;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(x(p) - at) < Math.abs(x(points[best]) - at)) best = i;
    });
    setActive(best);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const moves: Record<string, (i: number) => number> = {
      ArrowLeft: (i) => Math.max(0, i - 1),
      ArrowRight: (i) => Math.min(points.length - 1, i + 1),
      Home: () => 0,
      End: () => points.length - 1,
    };
    if (e.key === "Escape") return setActive(null);
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    setActive((i) => move(i ?? points.length - 1));
  }

  return (
    <figure className="m-0 min-w-0">
      <div
        ref={box}
        tabIndex={0}
        role="group"
        aria-label={`${title}. Use the arrow keys to read each day.`}
        className="relative touch-pan-y rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
        style={{ height: HEIGHT }}
        onPointerMove={(e) => nearest(e.clientX)}
        onPointerDown={(e) => nearest(e.clientX)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
        onBlur={() => setActive(null)}
        onKeyDown={onKeyDown}
      >
        {width > 0 && (
          <svg width={width} height={HEIGHT} aria-hidden className="block overflow-visible motion-safe:animate-appear">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--color-border)" />
                <text
                  x={PAD.left - 8}
                  y={y(t)}
                  dy="0.32em"
                  textAnchor="end"
                  fontSize={11}
                  fill="var(--color-text-secondary)"
                  style={{ fontVariantNumeric: "tabular-nums" }}
                >
                  {axisLabel(t, Math.max(Math.abs(min), Math.abs(max)))}
                </text>
              </g>
            ))}
            <text x={PAD.left} y={HEIGHT - 5} fontSize={11} fill="var(--color-text-secondary)">
              {shortDate(points[0].date)}
            </text>
            {points.length > 1 && (
              <text x={width - PAD.right} y={HEIGHT - 5} textAnchor="end" fontSize={11} fill="var(--color-text-secondary)">
                {shortDate(points[points.length - 1].date)}
              </text>
            )}
            {shown && (
              <line x1={x(shown)} x2={x(shown)} y1={PAD.top} y2={HEIGHT - PAD.bottom} stroke="var(--color-border-emphasized)" />
            )}
            <path d={path} fill="none" stroke={colour} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {[points[points.length - 1], ...(shown ? [shown] : [])].map((p, i) => (
              <circle key={i} cx={x(p)} cy={y(p.value)} r={4} fill={colour} stroke="var(--color-background-card)" strokeWidth={2} />
            ))}
          </svg>
        )}
        {shown && width > 0 && (
          <div
            role="status"
            className="pointer-events-none absolute top-0 whitespace-nowrap rounded-md border border-border bg-popover px-2 py-1 text-xs shadow-md"
            style={
              x(shown) > width / 2
                ? { right: width - x(shown) + 8 }
                : { left: x(shown) + 8 }
            }
          >
            <span className="font-semibold tabular-nums text-foreground">{read(shown)}</span>{" "}
            <span className="text-muted-foreground">{shortDate(shown.date, true)}</span>
          </div>
        )}
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Value</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.date}>
              <td>{shortDate(p.date, true)}</td>
              <td>{read(p)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** One style for the whole axis, chosen by its largest value. */
function axisLabel(value: number, largest: number): string {
  return largest >= 10_000
    ? value.toLocaleString("en-GB", { notation: "compact", maximumFractionDigits: 1 })
    : value.toLocaleString("en-GB", { maximumFractionDigits: 2 });
}
