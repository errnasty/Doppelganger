import { ChevronRight, Medal } from "lucide-react";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { cn } from "@/lib/utils";
import { topPeople } from "@/modules/home/lib/world/ranks";
import type { WorldRank } from "@/modules/home/queries";
import { RankBadge } from "./rank-badge";

/**
 * Under the name on Home: the rank, how many people that is, and the way to what
 * is behind it. Slim on a phone, where the double has to fit in the top half.
 */
export function RankLine({ data, late }: { data: WorldRank | null; late: boolean }) {
  const rank = data?.rank;
  const note = !data
    ? "Add your birth year and sex"
    : rank
      ? topPeople(data.share!)
      : late || !data.body
        ? "Waiting for your body data"
        : "Needs two of stamina, strength and mind";
  return (
    <div className={cn("group relative flex items-center gap-3 max-lg:-mt-4 max-lg:[&_*]:!leading-tight lg:-my-2", rank ? "max-lg:-mb-3" : "max-lg:-mb-6")}>
      {rank ? (
        <RankBadge rank={rank.id} className="h-11 w-11 lg:h-14 lg:w-14" />
      ) : (
        <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Medal className="h-5 w-5" />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <Link href="/home/rank" color="inherit" className="w-fit font-semibold after:absolute after:inset-0">
          {rank ? rank.name : "World rank"}
        </Link>
        <Text color="secondary" hasTabularNumbers>
          {note}
        </Text>
      </span>
      <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" />
    </div>
  );
}
