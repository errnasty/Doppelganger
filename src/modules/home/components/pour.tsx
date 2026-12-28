"use client";

import { useEffect, useState } from "react";
import { SymbolArt } from "@/components/symbols/symbol-art";
import type { Flow } from "@/components/symbols/pictures";
import { isStill } from "@/lib/ui/motion";
import type { CheckinRow } from "@/modules/home/store";
import { MIDDLE } from "./radar-geometry";

/** Longer than the streams run (pourPicture), and than the chart grows (radar.css). */
const LENGTH_MS = 2100;

// The hours just confirmed, on their way from the check-in to Home's chart.
let waiting: Flow[] | null = null;

/** Each kind of time that was confirmed, the most first, against the whole day. */
export function flowsOf(rows: Pick<CheckinRow, "feeds" | "minutes">[]): Flow[] {
  const total = rows.reduce((sum, r) => sum + r.minutes, 0);
  const kinds = Map.groupBy(rows.filter((r) => r.minutes > 0), (r): Flow["colour"] => r.feeds ?? "accent");
  return [...kinds]
    .map(([colour, mine]) => ({ colour, share: mine.reduce((sum, r) => sum + r.minutes, 0) / total }))
    .sort((a, b) => b.share - a.share);
}

export function pour(flows: Flow[]) {
  waiting = flows.length ? flows : null;
}

/** Runs what was just confirmed into the chart, which grows as it arrives. Home can be used meanwhile. */
export function Pour() {
  const [flows, setFlows] = useState(() => (waiting && !isStill() ? waiting : null));
  useEffect(() => {
    waiting = null;
    const done = setTimeout(() => setFlows(null), LENGTH_MS);
    return () => clearTimeout(done);
  }, []);
  return flows && <SymbolArt art={{ kind: "pour", flows, middle: MIDDLE }} className="h-full min-h-0" />;
}
