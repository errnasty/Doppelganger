"use client";

import { useEffect, useRef, useState } from "react";
import { usePreferences } from "@/lib/preferences/react";
import { isStill } from "@/lib/ui/motion";
import { cn } from "@/lib/utils";
import type { Arrival, Rank } from "@/modules/home/lib/world/ranks";
import { RankBadge, RankStones } from "./rank-badge";
import "./rank-reveal.css";

/**
 * A large badge with its stones. With an `arrival` it comes in its own way, once.
 * What is drawn is also said in words beside it.
 */
export function RankReveal({ rank, arrival, className }: { rank: Rank; arrival: Arrival | null; className?: string }) {
  const { symbolArt } = usePreferences("appearance");
  // Both are kept from the first render, so that remembering the rank doesn't cut it short.
  const [plays] = useState(arrival);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"waiting" | "playing" | "still">(plays && symbolArt ? "waiting" : "still");

  useEffect(() => {
    if (!plays || !symbolArt || isStill()) return setState("still");
    let stop: (() => void) | undefined;
    let gone = false;
    import("./rank-stage")
      .then((stage) => {
        if (gone || !canvas.current) return;
        setState("playing");
        // It stays as it ends: the same badge.
        stop = stage.play(canvas.current, plays);
      })
      .catch((err) => {
        console.error("rank-up:", err);
        if (!gone) setState("still");
      });
    return () => {
      gone = true;
      stop?.();
    };
  }, [plays, symbolArt]);

  return (
    <div aria-hidden data-rank-reveal={state} className={cn("rank-reveal relative aspect-[34/33] w-full", className)}>
      {state === "still" ? (
        <div className="absolute inset-0 flex flex-col items-center justify-between pb-[8%] pt-[10%] motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500">
          <RankBadge rank={rank.id} large className="h-auto w-[66%]" />
          <RankStones rank={rank.id} step={rank.step} />
        </div>
      ) : (
        <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
      )}
    </div>
  );
}
