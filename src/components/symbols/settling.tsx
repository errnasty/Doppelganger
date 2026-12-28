"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { standIn } from "./field";
import "./symbols.css";

const LENGTH_MS = 1100;

/** A short text whose letters start as changing symbols and settle one after another. */
export function Settling({ children: text, onDone }: { children: string; onDone: () => void }) {
  const letters = useRef<HTMLSpanElement>(null);
  const done = useEffectEvent(onDone);
  useEffect(() => {
    const all = [...(letters.current?.children ?? [])] as HTMLElement[];
    const began = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const ms = now - began;
      if (ms >= LENGTH_MS) return done();
      all.forEach((letter, i) => {
        const symbol = standIn(i, all.length, ms / LENGTH_MS, ms);
        letter.classList.toggle("loose-letter", symbol !== null);
        if (symbol) letter.dataset.symbol = symbol;
      });
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [text]);
  return (
    <span className="whitespace-nowrap">
      <span className="sr-only">{text}</span>
      <span aria-hidden ref={letters}>
        {[...text].map((letter, i) => (
          <span key={i} className="loose-letter" data-symbol={standIn(i, text.length, 0, 0)}>
            {letter}
          </span>
        ))}
      </span>
    </span>
  );
}
