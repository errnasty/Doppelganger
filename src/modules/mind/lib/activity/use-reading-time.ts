"use client";

import { useEffect } from "react";
import type { ActiveClock } from "./active-clock";
import type { ReadingEntry } from "./reading-entry";
import { queueReading, sendReading } from "./reading-queue";
import { useActiveClock } from "./use-active-clock";

/** How often an open item reports the time read so far. */
const REPORT_EVERY_MS = 60_000;

function reportReading(kind: ReadingEntry["kind"], id: string, clock: ActiveClock) {
  const seconds = clock.take(Date.now());
  if (seconds > 0) queueReading({ kind, id, seconds }, new Date());
  sendReading();
}

/**
 * Records active reading time for the open article or Directory item. Pass
 * null when nothing is being read (nothing open, or a note is being edited).
 */
export function useReadingTime(item: { kind: ReadingEntry["kind"]; id: string } | null) {
  const kind = item?.kind;
  const id = item?.id;

  const report = (clock: ActiveClock) => {
    if (kind && id) reportReading(kind, id, clock);
  };

  const clockRef = useActiveClock(kind && id ? `${kind}:${id}` : null, {
    onPause: report,
    onEnd: report,
  });

  useEffect(() => {
    if (!kind || !id) return;
    const timer = window.setInterval(() => {
      if (clockRef.current) reportReading(kind, id, clockRef.current);
    }, REPORT_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [clockRef, kind, id]);
}
