import * as React from "react";
import { cn } from "@/lib/utils";
import { BASE, FADE, GLOWS, INNER, OUTER } from "./brand-shape";

/**
 * The logo: the triangle Home draws of someone's stats, inside the one they are
 * growing into. The outline takes the colour of the text around it. The inner
 * triangle mixes the colours of Body, Mind, Money and Ask, the same in every
 * palette. The app icons are drawn from the same shapes by scripts/make-icons.mjs.
 *
 * Decoration by default, since the name nearly always stands beside it.
 */
export function BrandMark({ className }: { className?: string }) {
  // A page can have several logos, and one that's hidden can't lend its colours to another.
  const id = `logo${React.useId().replace(/\W/g, "")}`;
  return (
    <svg viewBox="4 7 92 83" fill="none" strokeLinejoin="round" aria-hidden className={cn("shrink-0", className)}>
      <defs>
        {GLOWS.map(({ tab, cx, cy, r }) => (
          <radialGradient key={tab} id={`${id}-${tab}`} gradientUnits="userSpaceOnUse" cx={cx} cy={cy} r={r}>
            {FADE.map(({ offset, opacity }) => (
              <stop key={offset} offset={offset} stopColor={`hsl(var(--logo-${tab}))`} stopOpacity={opacity} />
            ))}
          </radialGradient>
        ))}
      </defs>
      <path d={OUTER} stroke="currentColor" strokeWidth={7} />
      <path d={INNER} fill={`hsl(var(--logo-${BASE}))`} />
      {GLOWS.map(({ tab }) => (
        <path key={tab} d={INNER} fill={`url(#${id}-${tab})`} />
      ))}
    </svg>
  );
}
