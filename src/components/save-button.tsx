"use client";

import { Button, type ButtonProps } from "@astryxdesign/core/Button";

/** The button that saves a form. It turns into a tick once that has worked: pass `tick` to `save`. */
export function SaveButton({ pending, saved, ...button }: Omit<ButtonProps, "children" | "isLoading"> & { pending: boolean; saved: boolean }) {
  return (
    <>
      <Button {...button} isLoading={pending && !saved} className={saved ? "pointer-events-none" : undefined}>
        {saved ? (
          // The words keep their place, so the button keeps its size.
          <span data-saved className="relative inline-grid place-items-center">
            <span className="invisible">{button.label}</span>
            <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="absolute h-5 w-5">
              <path d="M4 12.5l5.5 5.5L20 6.5" pathLength={1} className="motion-safe:animate-draw" />
            </svg>
          </span>
        ) : undefined}
      </Button>
      <span role="status" className="sr-only">
        {saved ? "Saved" : ""}
      </span>
    </>
  );
}
