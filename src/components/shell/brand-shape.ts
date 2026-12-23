/**
 * The logo's shapes, for the page (brand-mark.tsx) and for the icon files
 * (scripts/make-icons.mjs). Its colours are the --logo-* ones in globals.css.
 *
 * The outer triangle is a line. The inner one is Ask's colour, with the other
 * three laid over it, each strongest in its own corner and fading to nothing at
 * `r`, so that they melt into one another.
 */
export const OUTER = "M50 13L91 84H9Z";
export const INNER = "M53.9 36.8L74.6 71.3A4.6 4.6 0 0 1 70 78.3L32 72.5A4.6 4.6 0 0 1 28.8 65.6L46 36.8A4.6 4.6 0 0 1 53.9 36.8Z";

export const BASE = "ask";
export const GLOWS = [
  { tab: "mind", cx: 23.5, cy: 68, r: 28.7 },
  { tab: "money", cx: 78.7, cy: 78.3, r: 31 },
  { tab: "body", cx: 50, cy: 31.2, r: 31 },
] as const;
/** How a glow fades: how far out, and how strong it still is there. */
export const FADE = [
  { offset: 0, opacity: 1 },
  { offset: 0.35, opacity: 0.9 },
  { offset: 1, opacity: 0 },
] as const;
