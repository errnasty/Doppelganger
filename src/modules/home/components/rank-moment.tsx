"use client";

import { useEffect, useState } from "react";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { seeRank } from "@/modules/home/actions";
import { type Arrival, arrivalOf, placeOf, type Rank, topPeople } from "@/modules/home/lib/world/ranks";
import { Moment } from "./level-up";
import { RankReveal } from "./rank-reveal";

const remember = (rank: Rank) => void seeRank(placeOf(rank)).catch((err) => console.error("world rank:", err));

/** A higher rank or step than any before it, shown once. */
export function RankMoment({ arrival, share }: { arrival: Arrival; share: number }) {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  const { rank } = arrival;
  return (
    <Moment
      label={`You reached ${rank.name}`}
      onClose={() => {
        setOpen(false);
        remember(rank);
      }}
    >
      <Text color="secondary">World rank</Text>
      <RankReveal rank={rank} arrival={arrival} className="max-w-sm" />
      <div className="flex flex-col gap-1">
        <Heading level={2}>{rank.name}</Heading>
        <Text color="secondary" hasTabularNumbers>
          {topPeople(share)}
        </Text>
      </div>
    </Moment>
  );
}

/** The badge at the top of the World rank page. A rank not seen before arrives here as well. */
export function TopBadge({ rank, seen }: { rank: Rank; seen: number | null }) {
  const [arrival] = useState(() => arrivalOf(rank, seen));
  useEffect(() => {
    if (arrival) remember(arrival.rank);
  }, [arrival]);
  return <RankReveal rank={rank} arrival={arrival} className="max-w-72" />;
}
