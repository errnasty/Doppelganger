"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { standIn } from "./field";
import "./symbols.css";

/**
 * A short text whose letters start as changing symbols and settle one after
 * another. `back` goes the other way, `hold` keeps it at the symbols until it's
 * taken away, and `wraps` lets it break into lines between its words.
 */
export function Settling({
  children: text,
  ms = 1100,
  back = false,
  hold = false,
  wraps = false,
  onDone,
}: {
  children: string;
  ms?: number;
  back?: boolean;
  hold?: boolean;
  wraps?: boolean;
  onDone?: () => void;
}) {
  const box = useRef<HTMLSpanElement>(null);
  const done = useEffectEvent(() => onDone?.());
  const start = back ? 1 : 0;
  useEffect(() => {
    const letters = [...(box.current?.querySelectorAll<HTMLElement>("[data-letter]") ?? [])];
    const began = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const passed = now - began;
      const p = hold ? 0 : Math.min(1, passed / ms);
      letters.forEach((letter, i) => {
        const symbol = standIn(i, letters.length, back ? 1 - p : p, passed);
        letter.classList.toggle("loose-letter", symbol !== null);
        if (symbol) letter.dataset.symbol = symbol;
      });
      if (p >= 1) return done();
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [text, ms, back, hold]);

  let at = 0;
  return (
    <span className={wraps ? undefined : "whitespace-nowrap"}>
      <span className="sr-only">{text}</span>
      <span aria-hidden ref={box}>
        {text.split(/(\s+)/).map((word, w) =>
          w % 2 ? (
            word
          ) : (
            <span key={w} className="whitespace-nowrap">
              {[...word].map((letter, i) => {
                const symbol = standIn(at++, text.length, start, 0);
                return (
                  <span key={i} data-letter className={symbol ? "loose-letter" : undefined} data-symbol={symbol}>
                    {letter}
                  </span>
                );
              })}
            </span>
          ),
        )}
      </span>
    </span>
  );
}
