"use client";

import { useState } from "react";

/** An amount, or dots in its place. Going from one to the other comes into focus; the first time just shows. */
export function Hideable({ shown, dots = "•••", children }: { shown: boolean; dots?: string; children: React.ReactNode }) {
  const [first] = useState(shown);
  const [changed, setChanged] = useState(false);
  if (shown !== first && !changed) setChanged(true);
  return (
    <span key={String(shown)} className={changed ? "inline-block motion-safe:animate-focus" : undefined}>
      {shown ? (
        children
      ) : (
        <>
          <span aria-hidden>{dots}</span>
          <span className="sr-only">Hidden</span>
        </>
      )}
    </span>
  );
}
