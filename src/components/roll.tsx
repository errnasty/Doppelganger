"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { isStill } from "@/lib/ui/motion";
import { lastSeen } from "@/lib/ui/seen";
import "./roll.css";

const LENGTH_MS = 1000;
const sizeOf = (text: string) => Number(text.replace(/[^\d.-]/g, "")) || 0;

/**
 * A figure that rolls over to its new value, digit by digit, when it's another
 * than the last time it was on screen. `name` says which figure it is, across
 * the app. The first time it's plain text.
 */
export function Roll({ name, children: text }: { name: string; children: string }) {
  const [from, setFrom] = useState<string | null>(null);
  useLayoutEffect(() => {
    const before = lastSeen(name, text);
    // Before it's painted, so the new figure isn't there for a moment first.
    if (before !== undefined && !isStill()) setFrom(before);
  }, [name, text]);
  useEffect(() => {
    if (from === null) return;
    const done = setTimeout(() => setFrom(null), LENGTH_MS);
    return () => clearTimeout(done);
  }, [from, text]);

  if (from === null || from === text) return text;
  const before = from.padStart(text.length).slice(-text.length);
  return (
    <span>
      <span className="sr-only">{text}</span>
      <span aria-hidden data-rolling={sizeOf(text) < sizeOf(from) ? "down" : "up"} className="tabular-nums">
        {[...text].map((char, i) =>
          char === before[i] ? (
            char
          ) : (
            // Counted from the end: the cents stay the cents when a digit joins in front.
            <span key={text.length - i} className="roll-cell">
              <span className="roll-new">{char}</span>
              <span className="roll-old">{before[i]}</span>
            </span>
          ),
        )}
      </span>
    </span>
  );
}
