import { ChevronRight, Medal } from "lucide-react";
import { Item } from "@astryxdesign/core/Item";
import { topAdults } from "@/modules/home/lib/world/ranks";
import type { WorldRank } from "@/modules/home/queries";
import { RankBadge } from "./rank-badge";

/** Under the name on Home: the rank, where that is among adults, and the way to what is behind it. */
export function RankLine({ data, late }: { data: WorldRank | null; late: boolean }) {
  const rank = data?.rank;
  const note = !data
    ? "Add your birth year and sex"
    : rank
      ? topAdults(data.share!)
      : late || !data.body
        ? "Waiting for your body data"
        : "Needs two of stamina, strength and knowledge";
  return (
    <Item
      // The row's own padding hangs outside, so the badge and the arrow keep to the edges of everything else.
      className="-mx-2"
      density="compact"
      href="/home/rank"
      label={rank ? rank.name : "World rank"}
      description={note}
      startContent={
        rank ? (
          <RankBadge rank={rank.id} flush className="h-12 w-12 lg:h-14 lg:w-14" />
        ) : (
          <span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <Medal className="h-5 w-5" />
          </span>
        )
      }
      endContent={<ChevronRight aria-hidden className="-mr-1.5 h-4 w-4 text-muted-foreground" />}
    />
  );
}
