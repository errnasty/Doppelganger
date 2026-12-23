import { cn } from "@/lib/utils";

/**
 * The logo: the triangle Home draws of someone's three stats, inside the one
 * they are growing into. The outline takes the colour of the text around it and
 * the inner triangle the palette's, so it fits every theme and stays the same in
 * every tab. The app icons are
 * drawn from the same shapes by scripts/make-icons.mjs.
 *
 * Decoration by default, since the name nearly always stands beside it.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="4 7 92 83" fill="none" strokeLinejoin="round" aria-hidden className={cn("shrink-0", className)}>
      <path d="M50 13L91 84H9Z" stroke="currentColor" strokeWidth={8} />
      <path d="M50 41L68 71L35 66Z" fill="hsl(var(--own-brand))" stroke="hsl(var(--own-brand))" strokeWidth={8} />
    </svg>
  );
}
