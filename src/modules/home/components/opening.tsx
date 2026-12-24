"use client";

import { useEffect, useState } from "react";
import { Roll } from "@/components/roll";
import "./opening.css";

// Lives as long as the open app: a full load starts it again, moving between
// tabs doesn't. The server never sets it, so both sides agree on a first load.
let opened = false;

/** Past the last frame in opening.css, so taking the attribute away changes nothing on screen. */
const LENGTH_MS = 2000;

/** Plays Home's opening (opening.css) the first time Home is shown after the app starts. */
export function Opening({ children }: { children: React.ReactNode }) {
  const [playing, setPlaying] = useState(() => !opened);
  useEffect(() => {
    opened = true;
    const done = setTimeout(() => setPlaying(false), LENGTH_MS);
    return () => clearTimeout(done);
  }, []);
  return (
    <div data-opening={playing || undefined} className="flex flex-col gap-6">
      {children}
    </div>
  );
}

/** A number that counts up while the opening plays. With a `name` it rolls over when it has changed. */
export function CountUp({ value, name }: { value: number; name?: string }) {
  return (
    <span className="opening-count tabular-nums" style={{ "--count-to": value } as React.CSSProperties}>
      <span>{name ? <Roll name={name}>{String(value)}</Roll> : value}</span>
    </span>
  );
}
