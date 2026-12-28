"use client";

import { useEffect } from "react";
import { useTween } from "@/components/use-tween";
import { SHADE, at, colourOf, points, share } from "./radar-geometry";
import type { StatRow } from "./stats";

// The shape last shown while the app has been open: a new one grows out of it.
let last: number[] | null = null;

/** The three stats as one shape, each colouring its part. */
export function RadarShape({ rows }: { rows: StatRow[] }) {
  const to = rows.map((r) => r.value ?? 0);
  const moving = useTween(to, to.join(), last, 700);
  useEffect(() => {
    last = to;
  });
  const now = moving ?? to;
  return (
    <>
      {rows.some((r) => r.value !== null) && (
        <>
          {rows.map((r, i) => (
            <polygon key={r.id} points={share(now, i)} fill={colourOf(r.id)} fillOpacity={SHADE} className="radar-shade" />
          ))}
          <polygon points={points(now)} fill="none" stroke="var(--color-accent)" strokeWidth={2.25} strokeLinejoin="round" />
        </>
      )}
      {rows.map((r, i) => {
        const [x, y] = at(i, now[i]);
        return r.value === null ? null : (
          <circle key={r.id} cx={x} cy={y} r={7} fill={colourOf(r.id)} stroke="var(--color-background-body)" strokeWidth={2} />
        );
      })}
    </>
  );
}
