import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { Screen } from "@/components/screen";
import { WhenBodyWakes } from "@/components/when-body-wakes";
import { cn } from "@/lib/utils";
import { RANKS, topPeople, topShare } from "@/modules/home/lib/world/ranks";
import { SOURCES } from "@/modules/home/lib/world/sources";
import type { loadRank } from "@/modules/home/queries";
import { PersonForm } from "./person-form";
import { RankBadge, RankStones } from "./rank-badge";
import { TopBadge } from "./rank-moment";
import { RankPart } from "./rank-part";

/** The rank, the three parts it is made of, and the ranks there are. */
export function RankScreen({ data: { rank: data, bodyLate } }: { data: Awaited<ReturnType<typeof loadRank>> }) {
  if (!data) {
    return (
      <Screen>
        <Heading level={1}>World rank</Heading>
        <PersonForm known={null} />
        <Ranks now={null} />
        <Sources />
      </Screen>
    );
  }
  const { rank, share, parts, body, seen, person, birthYear } = data;
  return (
    <Screen>
      {bodyLate && <WhenBodyWakes asked={Date.now()} />}
      <Heading level={1}>World rank</Heading>
      {rank ? (
        <div className="flex flex-col items-center text-center">
          {/* Another rank, or other people to compare with, is another badge to unfold. */}
          <TopBadge key={`${rank.id}-${birthYear}-${person.sex}`} rank={rank} seen={seen} />
          <RankStones rank={rank.id} step={rank.step} />
          <Heading level={2} className="mt-2">{rank.name}</Heading>
          <Text hasTabularNumbers>{topPeople(share!)}</Text>
          <Text color="secondary" hasTabularNumbers>{topShare(share!)} of adults</Text>
        </div>
      ) : (
        <Text color="secondary">{bodyLate ? "Waiting for your body data" : "Your rank appears once two of these have one."}</Text>
      )}
      <Card padding={0}>
        <ul className="flex flex-col divide-y divide-border">
          {parts.map((p) => (
            <RankPart key={p.id} part={p} body={body} />
          ))}
        </ul>
      </Card>
      <PersonForm key={`${birthYear}-${person.sex}`} known={{ birthYear, sex: person.sex }} />
      <Ranks now={rank?.tier ?? null} />
      <Sources />
    </Screen>
  );
}

function Ranks({ now }: { now: number | null }) {
  return (
    <section className="flex flex-col gap-3">
      <Heading level={2}>Ranks</Heading>
      <ul className="grid grid-cols-4 gap-x-2 gap-y-4 sm:grid-cols-7">
        {RANKS.map((r, tier) => (
          <li key={r.id} aria-current={tier === now || undefined} className={cn("flex flex-col items-center rounded-lg pb-2 text-center", tier === now && "bg-muted")}>
            <RankBadge rank={r.id} className="h-16 w-16" />
            <Text type="supporting" weight={tier === now ? "semibold" : undefined}>{r.name}</Text>
            <Text type="supporting" color="secondary" hasTabularNumbers>{r.top === 1 ? "Everyone" : topShare(r.top)}</Text>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Sources() {
  return (
    <section className="flex flex-col gap-2">
      <Heading level={2}>Sources</Heading>
      <Text color="secondary">Estimated from published studies of adults, not a live leaderboard. Most of the people in them live in Europe and the United States.</Text>
      <ul className="flex flex-col gap-1">
        {SOURCES.map((s) => (
          <li key={s.href} className="flex flex-wrap items-baseline gap-x-2">
            <Link href={s.href} target="_blank" rel="noreferrer">
              {s.what}
            </Link>
            <Text type="supporting" color="secondary">{s.who}</Text>
          </li>
        ))}
      </ul>
    </section>
  );
}
