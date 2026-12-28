"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { usePreferences } from "@/lib/preferences/react";
import { cn } from "@/lib/utils";
import type { Art, play } from "./stage";

type Drawn = { art: Art; once?: string; label?: string; className: string; style?: React.CSSProperties };

/** Whether someone wants symbol art at all (Settings, Appearance). */
export const useSymbolArt = () => usePreferences("appearance").symbolArt;

/**
 * A picture made of symbols. It's decoration: whatever it shows is also on the
 * page in words, and screen readers skip it, unless a `label` says what it is.
 * Give it a height; it never sits behind text. With symbol art off, `children`
 * stand there instead.
 *
 * `once` names it, so that it plays the first time only.
 */
export function SymbolArt({ children, ...picture }: Drawn & { children?: React.ReactNode }) {
  const on = useSymbolArt();
  return on ? <Canvas {...picture} /> : children;
}

function Canvas({ art, once, label, className, style }: Drawn) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const playing = useRef<ReturnType<typeof play> | null>(null);
  // Compared by what's in it: a server component sends a new object every time.
  const made = JSON.stringify(art);
  const begin = useEffectEvent((start: typeof play) => {
    if (canvas.current) playing.current = start(canvas.current, art, once);
  });
  useEffect(() => {
    let gone = false;
    // The drawing itself loads after the page, and only where there's a picture.
    import("./stage").then((stage) => gone || begin(stage.play)).catch(() => {});
    return () => {
      gone = true;
      playing.current?.end();
      playing.current = null;
    };
  }, []);
  const first = useRef(made);
  useEffect(() => {
    if (first.current === made) return;
    first.current = made;
    playing.current?.change(JSON.parse(made) as Art);
  }, [made]);
  const said = label ? ({ role: "img", "aria-label": label } as const) : { "aria-hidden": true };
  return <canvas ref={canvas} {...said} data-symbols={art.kind} style={style} className={cn("block w-full", className)} />;
}
