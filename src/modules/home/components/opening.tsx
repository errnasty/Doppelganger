"use client";

import { useEffect, useState } from "react";
import { Roll } from "@/components/roll";
import { standIns } from "@/components/symbols/field";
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

/** How many rows of symbols pass before a figure is there. Opening.css steps through them. */
const TURNS = 6;
const turns = (text: string) => {
  // Neighbouring figures shouldn't go through the same symbols.
  const from = [...text].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 40;
  const symbols = standIns(from + TURNS * text.length);
  return Array.from({ length: TURNS }, (_, i) => symbols.slice(from + i * text.length, from + (i + 1) * text.length)).join("\n");
};

/** A figure that is changing symbols while the opening plays. Without symbol art it's simply there. */
export function Settles({ text, children = text }: { text: string; children?: React.ReactNode }) {
  return (
    <span className="opening-settles">
      <span>{children}</span>
      <span aria-hidden className="opening-turns" data-turns={turns(text)} />
    </span>
  );
}

/**
 * A number that settles out of symbols while the opening plays, or counts up
 * without symbol art. With a `name` it rolls over when it has changed.
 */
export function CountUp({ value, name }: { value: number; name?: string }) {
  return (
    <Settles text={String(value)}>
      <span className="opening-count tabular-nums" style={{ "--count-to": value } as React.CSSProperties}>
        <span>{name ? <Roll name={name}>{String(value)}</Roll> : value}</span>
      </span>
    </Settles>
  );
}
