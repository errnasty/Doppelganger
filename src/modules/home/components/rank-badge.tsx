import type { RankId } from "@/modules/home/lib/world/ranks";
import { cn } from "@/lib/utils";
import "./rank-badge.css";

/** Drawn by scripts/make-ranks.mjs. */
const PICTURES = "/icons/ranks-wreath";
const PARTS = ["left", "right", "middle"] as const;

/** A rank's badge. Its name is always written beside it. `opening` unfolds the wings once. */
export function RankBadge({ rank, className, opening = false }: { rank: RankId; className: string; opening?: boolean }) {
  return (
    <span aria-hidden className={cn("relative block shrink-0", className, opening && "rank-opening")}>
      {(opening ? PARTS : [null]).map((part) => (
        // eslint-disable-next-line @next/next/no-img-element -- a small drawing, already as small as it gets
        <img key={part} src={`${PICTURES}/${rank}${part ? `-${part}` : ""}.svg`} alt="" width={166} height={166} className="absolute inset-0 h-full w-full" />
      ))}
    </span>
  );
}

/** One, two or three stones: how far into the rank. */
export function RankStones({ rank, step }: { rank: RankId; step: number }) {
  return (
    <span aria-hidden className="flex justify-center gap-0.5">
      {Array.from({ length: step }, (_, i) => (
        // eslint-disable-next-line @next/next/no-img-element -- as above
        <img key={i} src={`${PICTURES}/${rank}-stone.svg`} alt="" width={20} height={24} className="h-5 w-auto" />
      ))}
    </span>
  );
}
