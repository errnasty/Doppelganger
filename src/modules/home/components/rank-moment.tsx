"use client";

import { useEffect, useState } from "react";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { seeRank } from "@/modules/home/actions";
import { type Rank, topPeople } from "@/modules/home/lib/world/ranks";
import { Moment } from "./level-up";
import { RankBadge } from "./rank-badge";

const remember = (tier: number) => void seeRank(tier).catch((err) => console.error("world rank:", err));

/** A higher rank than any before it, shown once. */
export function RankMoment({ rank, share }: { rank: Rank; share: number }) {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return (
    <Moment
      label={`You reached ${rank.name}`}
      onClose={() => {
        setOpen(false);
        remember(rank.tier);
      }}
    >
      <Text color="secondary">World rank</Text>
      <RankBadge rank={rank.id} className="h-64 w-64" opening />
      <div className="flex flex-col gap-1">
        <Heading level={2}>{rank.name}</Heading>
        <Text color="secondary" hasTabularNumbers>
          {topPeople(share)}
        </Text>
      </div>
    </Moment>
  );
}

/** The badge at the top of the World rank page. A rank not seen before unfolds here as well. */
export function TopBadge({ rank, seen }: { rank: Rank; seen: number | null }) {
  // Kept from the first render, so that remembering it doesn't cut it short.
  const [opening] = useState(seen === null || rank.tier > seen);
  const { tier } = rank;
  useEffect(() => {
    if (opening) remember(tier);
  }, [opening, tier]);
  return <RankBadge rank={rank.id} className="h-48 w-48" opening={opening} />;
}
