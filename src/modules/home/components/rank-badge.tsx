import type { RankId } from "@/modules/home/lib/world/ranks";
import { cn } from "@/lib/utils";

/** Written by scripts/make-ranks.mjs. */
const PICTURES = "/icons/ranks-medal";

/** How far in from the left each drawing starts, in hundredths of its box. They share one box, so that their medals line up in a list. */
const INSET: Record<RankId, number> = { bronze: 15, silver: 13, gold: 11, platinum: 10, moon: 9, earth: 4, sun: 6 };

/** A rank's badge. Its name is always written beside it. `flush`: the drawing, not its box, starts at the edge. */
export function RankBadge({ rank, className, large = false, flush = false }: { rank: RankId; className: string; large?: boolean; flush?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a small drawing, already as small as it gets
    <img aria-hidden src={`${PICTURES}/${rank}${large ? "-large" : ""}.svg`} alt="" width={184} height={184} className={cn("block shrink-0", className)} style={flush ? { transform: `translateX(-${INSET[rank]}%)` } : undefined} />
  );
}

/** One, two or three stones: how far into the rank. */
export function RankStones({ rank, step }: { rank: RankId; step: number }) {
  return (
    <span aria-hidden className="flex justify-center gap-1">
      {Array.from({ length: step }, (_, i) => (
        // eslint-disable-next-line @next/next/no-img-element -- as above
        <img key={i} src={`${PICTURES}/${rank}-stone.svg`} alt="" width={20} height={24} className="h-5 w-auto" />
      ))}
    </span>
  );
}
