"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { BrandMark } from "@/components/shell/brand-mark";
import { useSymbolArt } from "@/components/symbols/symbol-art";
import type { flow } from "./streams-stage";

/** Small pieces of a day, carried along to the logo. Made up. */
const WORDS = ["Ran 8.2 km", "5 × 60 kg", "How did I sleep?", "12 cards", "Read 40 min", "Spent $12.40", "Saved $50"];

/**
 * The streams behind the front page's first screen. Put it first in the
 * section it fills. It's decoration, and screen readers skip it.
 */
export function StreamsArt() {
  return useSymbolArt() ? <Canvas /> : null;
}

function Canvas() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const flowing = useRef<ReturnType<typeof flow> | null>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    let gone = false;
    import("./streams-stage")
      .then((stage) => {
        const hero = canvas.current?.closest("section");
        if (gone || !canvas.current || !hero || !words.current) return;
        flowing.current = stage.flow(canvas.current, hero, [...words.current.children] as HTMLElement[]);
      })
      .catch(() => {});
    return () => {
      gone = true;
      flowing.current?.end();
      flowing.current = null;
    };
  }, []);

  return (
    <>
      <canvas ref={canvas} aria-hidden data-symbols="streams" className="absolute inset-0 h-full w-full" />
      <div ref={words} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        {WORDS.map((word) => (
          <span key={word} className="absolute left-0 top-0 whitespace-nowrap bg-background px-1.5 font-mono text-xs font-semibold opacity-0">
            {word}
          </span>
        ))}
      </div>
      <button
        type="button"
        onClick={() => {
          setPaused(!paused);
          flowing.current?.pause(!paused);
        }}
        aria-label={paused ? "Play the animation" : "Pause the animation"}
        data-clear="all"
        className="streams-pause absolute bottom-3 right-3 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full bg-background text-muted-foreground transition-colors hover:text-foreground"
      >
        {paused ? <Play aria-hidden className="h-4 w-4" /> : <Pause aria-hidden className="h-4 w-4" />}
      </button>
    </>
  );
}

/** Where the streams end. With symbol art off, the logo itself stands here. */
export function StreamsMark({ className }: { className?: string }) {
  const art = useSymbolArt();
  return (
    <div data-mark className={className}>
      {!art && <BrandMark className="mx-auto h-full max-w-full" />}
    </div>
  );
}
