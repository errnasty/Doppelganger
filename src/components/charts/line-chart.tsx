"use client";

import { useEffect, useRef, useState } from "react";
import { niceTicks, paceTicks } from "@/components/charts/scale";
import { SymbolArt, useSymbolArt } from "@/components/symbols/symbol-art";
import { useTween } from "@/components/use-tween";
import { clock } from "@/lib/clock";

export type ChartPoint = {
  date: string;
  value: number;
  label?: string;
  /** Something happened here, such as a trade. */
  marked?: boolean;
};
export type TracePoint = { at: number; where: string; value: number; text: string };

/** One reading: where it sits along the bottom, and how it is read out. */
type Spot = { at: number; where: string; value: number; label: string; marked?: boolean };

const HEIGHT = 160;
const PAD = { top: 10, right: 12, bottom: 22, left: 44 };
/** How many straight pieces a line is made of while it bends into another. */
const BENDS = 60;
/** The most rows worth hearing one after another. */
const TABLE_ROWS = 30;
const dayOf = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;
const shortDate = (iso: string, withYear = false) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });

/**
 * One series over time.
 *
 * `label` on a point is how its value reads; the axis uses plain round numbers.
 */
export function LineChart({
  title,
  points,
  stretch,
  ...rest
}: {
  title: string;
  points: ChartPoint[];
  colour?: string;
  includeZero?: boolean;
  /** Fixes the axis, for a score that always runs 0–100. */
  range?: [number, number];
  /** A dashed line across the chart. Say what it is beside the chart. */
  level?: number;
  /** Shades from one value to another across the chart. Say what it is beside the chart. */
  band?: [number, number];
  /** Leaves the numbers off the side. Each point's `label` is the caller's to hide. */
  hideValues?: boolean;
  /** Shades what's under the line, for an amount rather than a score. */
  filled?: boolean;
  /** Written after each number on the side. */
  unit?: string;
  /** A second line, dashed, with a value for each point. Say what it is beside the chart. */
  other?: number[];
  /** Shades a stretch of days. Say what it is beside the chart. */
  stretch?: { from: string; to: string };
}) {
  if (points.length === 0) return null;
  const [first, last] = [points[0].date, points[points.length - 1].date];
  const years = first.slice(0, 4) !== last.slice(0, 4);
  return (
    <Plot
      {...rest}
      soft={!rest.band}
      stretch={stretch && [dayOf(stretch.from), dayOf(stretch.to)]}
      title={title}
      hint="Use the arrow keys to read each day."
      along="Date"
      ends={[shortDate(first, years), points.length > 1 ? shortDate(last, years) : ""]}
      spots={points.map((p) => ({
        at: dayOf(p.date),
        where: shortDate(p.date, true),
        value: p.value,
        label: p.label ?? p.value.toLocaleString("en-GB"),
        marked: p.marked,
      }))}
    />
  );
}

/** One reading along an activity, by distance or by time. */
export function TraceChart({
  title,
  points,
  colour,
  pace = false,
}: {
  title: string;
  points: TracePoint[];
  colour?: string;
  /** Seconds per kilometre: read as minutes, with faster at the top. */
  pace?: boolean;
}) {
  if (points.length === 0) return null;
  return (
    <Plot
      title={title}
      hint="Use the arrow keys to read along it."
      along="At"
      colour={colour}
      pace={pace}
      ends={["Start", points[points.length - 1].where]}
      spots={points.map((p) => ({ at: p.at, where: p.where, value: p.value, label: p.text }))}
    />
  );
}

/**
 * A crosshair follows the pointer or the arrow keys, and the same numbers are
 * available as a table to a screen reader.
 */
function Plot({
  title,
  hint,
  along,
  spots,
  ends,
  colour = "var(--color-accent)",
  includeZero = false,
  range,
  level,
  band,
  pace = false,
  hideValues = false,
  filled = false,
  soft = false,
  unit = "",
  other,
  stretch,
}: {
  title: string;
  hint: string;
  /** What the bottom axis counts, for the table. */
  along: string;
  spots: Spot[];
  ends: [string, string];
  colour?: string;
  includeZero?: boolean;
  range?: [number, number];
  level?: number;
  band?: [number, number];
  pace?: boolean;
  hideValues?: boolean;
  filled?: boolean;
  /** With symbol art, shades what's under the line with symbols that thin out. */
  soft?: boolean;
  unit?: string;
  other?: number[];
  stretch?: [number, number];
}) {
  const symbols = useSymbolArt() && soft;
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

  const values = [...spots.map((p) => p.value), ...(includeZero ? [0] : []), ...(level === undefined ? [] : [level]), ...(band ?? []), ...(other ?? [])];
  const low = range?.[0] ?? Math.min(...values);
  const high = range?.[1] ?? Math.max(...values);
  const ticks = range ? [low, (low + high) / 2, high] : pace ? paceTicks(low, high) : niceTicks(low, high);
  const [min, max] = [ticks[0], ticks[ticks.length - 1]];
  const last = spots.length - 1;
  const first = spots[0].at;
  const span = spots[last].at - first || 1;
  const inner = Math.max(1, width - PAD.left - PAD.right);
  const across = (at: number) => PAD.left + ((at - first) / span) * inner;
  const x = (p: Spot) => across(p.at);
  const y = (v: number) => {
    const up = (v - min) / (max - min);
    return PAD.top + (pace ? up : 1 - up) * (HEIGHT - PAD.top - PAD.bottom);
  };
  // Another stretch of time: the line bends from the old one into the new.
  const bending = useTween(heights(spots, y), `${first} ${spots[last].at} ${spots.length} ${spots[last].value}`);
  const path = bending
    ? bending.map((h, i) => `${i ? "L" : "M"}${(PAD.left + (i / BENDS) * inner).toFixed(1)},${h.toFixed(1)}`).join("")
    : spots.map((p, i) => `${i ? "L" : "M"}${x(p).toFixed(1)},${y(p.value).toFixed(1)}`).join("");
  const shown = active === null ? null : spots[Math.min(active, last)];
  const every = Math.ceil(spots.length / (spots.length > 2 * TABLE_ROWS ? TABLE_ROWS : spots.length));

  function nearest(clientX: number) {
    const left = box.current?.getBoundingClientRect().left ?? 0;
    const at = clientX - left;
    let best = 0;
    spots.forEach((p, i) => {
      if (Math.abs(x(p) - at) < Math.abs(x(spots[best]) - at)) best = i;
    });
    setActive(best);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const moves: Record<string, (i: number) => number> = {
      ArrowLeft: (i) => Math.max(0, i - 1),
      ArrowRight: (i) => Math.min(last, i + 1),
      Home: () => 0,
      End: () => last,
    };
    if (e.key === "Escape") return setActive(null);
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    setActive((i) => move(i ?? last));
  }

  return (
    <figure className="m-0 min-w-0">
      <div
        ref={box}
        tabIndex={0}
        role="group"
        aria-label={`${title}. ${hint}`}
        className="relative touch-pan-y rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
        style={{ height: HEIGHT }}
        onPointerMove={(e) => nearest(e.clientX)}
        onPointerDown={(e) => nearest(e.clientX)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
        onBlur={() => setActive(null)}
        onKeyDown={onKeyDown}
      >
        {width > 0 && symbols && spots.length > 1 && (
          <SymbolArt
            art={{ kind: "area", heights: heights(spots, y).map((h) => Math.round((1 - (h - PAD.top) / (HEIGHT - PAD.top - PAD.bottom)) * 1000) / 1000) }}
            once={`chart-${title}`}
            className="absolute"
            style={{ color: colour, left: PAD.left, top: PAD.top, width: inner, height: HEIGHT - PAD.top - PAD.bottom }}
          />
        )}
        {width > 0 && (
          <svg width={width} height={HEIGHT} aria-hidden className="relative block overflow-visible motion-safe:animate-appear">
            {stretch && (
              <rect
                x={across(stretch[0])}
                width={Math.max(2, across(stretch[1]) - across(stretch[0]))}
                y={PAD.top}
                height={HEIGHT - PAD.top - PAD.bottom}
                fill="var(--color-text-secondary)"
                fillOpacity={0.14}
              />
            )}
            {band && (
              <rect
                x={PAD.left}
                width={inner}
                y={y(band[1])}
                height={Math.max(1, y(band[0]) - y(band[1]))}
                fill="var(--color-text-secondary)"
                fillOpacity={0.14}
              />
            )}
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--color-border)" />
                {!hideValues && (
                  <text
                    x={PAD.left - 8}
                    y={y(t)}
                    dy="0.32em"
                    textAnchor="end"
                    fontSize={11}
                    fill="var(--color-text-secondary)"
                    style={{ fontVariantNumeric: "tabular-nums" }}
                  >
                    {pace ? clock(t) : axisLabel(t, Math.max(Math.abs(min), Math.abs(max))) + unit}
                  </text>
                )}
              </g>
            ))}
            <text x={PAD.left} y={HEIGHT - 5} fontSize={11} fill="var(--color-text-secondary)">
              {ends[0]}
            </text>
            <text x={width - PAD.right} y={HEIGHT - 5} textAnchor="end" fontSize={11} fill="var(--color-text-secondary)">
              {ends[1]}
            </text>
            {level !== undefined && (
              <line
                x1={PAD.left}
                x2={width - PAD.right}
                y1={y(level)}
                y2={y(level)}
                stroke="var(--color-text-secondary)"
                strokeDasharray="4 4"
              />
            )}
            {shown && (
              <line x1={x(shown)} x2={x(shown)} y1={PAD.top} y2={HEIGHT - PAD.bottom} stroke="var(--color-border-emphasized)" />
            )}
            {filled && !symbols && (
              <path d={`${path}L${x(spots[last]).toFixed(1)},${HEIGHT - PAD.bottom}L${PAD.left},${HEIGHT - PAD.bottom}Z`} fill={colour} fillOpacity={0.2} />
            )}
            {other && (
              <path
                d={spots.map((p, i) => `${i ? "L" : "M"}${x(p).toFixed(1)},${y(other[i]).toFixed(1)}`).join("")}
                fill="none"
                stroke="var(--color-text-secondary)"
                strokeWidth={1.5}
                strokeDasharray="4 3"
                strokeLinejoin="round"
              />
            )}
            <path d={path} fill="none" stroke={colour} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {(bending ? [] : spots)
              .filter((p) => p.marked)
              .map((p) => (
                <circle key={p.at} cx={x(p)} cy={y(p.value)} r={4} fill="var(--color-background-card)" stroke={colour} strokeWidth={2} />
              ))}
            {(bending ? [] : [spots[last], ...(shown ? [shown] : [])]).map((p, i) => (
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
            <span className="font-semibold tabular-nums text-foreground">{shown.label}</span>{" "}
            <span className="text-muted-foreground">{shown.where}</span>
          </div>
        )}
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">{along}</th>
            <th scope="col">Value</th>
          </tr>
        </thead>
        <tbody>
          {spots
            .filter((_, i) => i % every === 0 || i === last || spots[i].marked)
            .map((p) => (
              <tr key={p.at}>
                <td>{p.where}</td>
                <td>{p.label}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </figure>
  );
}

/** The line's height at even steps along the chart, so that two lines with different days can be compared. */
function heights(spots: Spot[], y: (value: number) => number): number[] {
  const first = spots[0].at;
  const span = spots[spots.length - 1].at - first || 1;
  let i = 0;
  return Array.from({ length: BENDS + 1 }, (_, step) => {
    const at = first + (step / BENDS) * span;
    while (i < spots.length - 2 && spots[i + 1].at < at) i++;
    const [a, b] = [spots[i], spots[Math.min(i + 1, spots.length - 1)]];
    const share = b.at === a.at ? 0 : Math.min(1, Math.max(0, (at - a.at) / (b.at - a.at)));
    return y(a.value + (b.value - a.value) * share);
  });
}

/** One style for the whole axis, chosen by its largest value. */
function axisLabel(value: number, largest: number): string {
  return largest >= 10_000
    ? value.toLocaleString("en-GB", { notation: "compact", maximumFractionDigits: 1 })
    : value.toLocaleString("en-GB", { maximumFractionDigits: 2 });
}
