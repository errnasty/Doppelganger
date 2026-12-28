"use client";

import { useState } from "react";
import { Roll } from "@/components/roll";
import { standIns } from "@/components/symbols/field";
import { Settling } from "@/components/symbols/settling";
import { useSymbolArt } from "@/components/symbols/symbol-art";
import { isStill } from "@/lib/ui/motion";
import { lastSeen } from "@/lib/ui/seen";

/**
 * An amount, or symbols in its place that turn into it when it's shown. There
 * are always as many of them, so they don't give its size away. The first time
 * it just shows. With a `name` it rolls over when it's another amount than last
 * time (roll.tsx). Without symbol art it's dots, and comes into focus.
 */
export function Hideable({ shown, dots = 5, name, children: text }: { shown: boolean; dots?: number; name?: string; children: string }) {
  const symbols = useSymbolArt();
  const [was, setWas] = useState(shown);
  const [changed, setChanged] = useState(false);
  const [settling, setSettling] = useState(false);
  if (shown !== was) {
    setWas(shown);
    setChanged(true);
    setSettling(shown && symbols && !isStill());
  }
  if (shown && settling) {
    return (
      <Settling
        onDone={() => {
          // It has just changed before their eyes, so it needn't roll as well.
          if (name) lastSeen(name, text);
          setSettling(false);
        }}
      >
        {text}
      </Settling>
    );
  }
  return (
    <span key={String(shown)} className={changed && !(shown && symbols) ? "inline-block motion-safe:animate-focus" : undefined}>
      {!shown ? (
        <>
          <span aria-hidden className={symbols ? "stand-ins" : undefined}>
            {symbols ? standIns(dots) : "•".repeat(dots)}
          </span>
          <span className="sr-only">Hidden</span>
        </>
      ) : name ? (
        <Roll name={name}>{text}</Roll>
      ) : (
        text
      )}
    </span>
  );
}
