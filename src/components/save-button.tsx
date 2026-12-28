"use client";

import { Button, type ButtonProps } from "@astryxdesign/core/Button";
import { Settling } from "@/components/symbols/settling";
import { useSymbolArt } from "@/components/symbols/symbol-art";
import { isStill } from "@/lib/ui/motion";

/** Less than the page waits before it closes (use-save.ts). */
const SETTLES_MS = 280;

/**
 * The button that saves a form. Pass `tick` to `save`. Its word is symbols
 * while that's going on and then says "Saved". Without symbol art it's a
 * spinner that turns into a tick.
 */
export function SaveButton({ pending, saved, ...button }: Omit<ButtonProps, "children" | "isLoading"> & { pending: boolean; saved: boolean }) {
  const busy = pending || saved;
  // The server can't know about motion, and never draws a busy button.
  const symbols = useSymbolArt() && busy && !isStill();
  return (
    <>
      <Button
        {...button}
        {...(symbols
          ? {
              "aria-busy": pending,
              "aria-disabled": true,
              // Enter in a field presses it as well.
              onClick: (e: React.MouseEvent) => e.preventDefault(),
            }
          : {})}
        isLoading={!symbols && pending && !saved}
        className={busy ? "pointer-events-none" : undefined}
      >
        {saved ? (
          // The words keep their place, so the button keeps its size.
          <span data-saved className="relative inline-grid place-items-center [--loose-letter:currentColor] [&>*]:[grid-area:1/1]">
            <span className="invisible">{button.label}</span>
            {symbols ? (
              <Settling ms={SETTLES_MS}>Saved</Settling>
            ) : (
              <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
                <path d="M4 12.5l5.5 5.5L20 6.5" pathLength={1} className="motion-safe:animate-draw" />
              </svg>
            )}
          </span>
        ) : symbols ? (
          <span className="[--loose-letter:currentColor]">
            <Settling hold>{button.label}</Settling>
          </span>
        ) : undefined}
      </Button>
      <span role="status" className="sr-only">
        {saved ? "Saved" : ""}
      </span>
    </>
  );
}
