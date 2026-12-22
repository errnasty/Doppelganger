"use client";

import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Dialog } from "@astryxdesign/core/Dialog";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { seeLevels } from "@/modules/home/actions";
import { minutesFor, rankOf, startsRank } from "@/modules/home/lib/levels";
import type { LevelUp } from "@/modules/home/store";

/** The rare full-screen moment. Several level-ups are shown one after another. */
export function LevelUpMoment({ levels }: { levels: LevelUp[] }) {
  // Kept from the first render: marking them seen refreshes the page beneath.
  const [shown] = useState(levels);
  const [index, setIndex] = useState(0);
  const now = shown[index];

  function next() {
    if (index === shown.length - 1) void seeLevels().catch((err) => console.error("level-up:", err));
    setIndex(index + 1);
  }

  if (!now) return null;
  const rank = startsRank(now.level);
  return (
    <Dialog isOpen variant="fullscreen" aria-label={`${now.name} reached level ${now.level}`} onOpenChange={(open) => !open && next()}>
      <div className="flex h-full min-h-[80dvh] flex-col items-center justify-center gap-6 text-center">
        <Text color="secondary">{now.name}</Text>
        <div className="motion-safe:animate-in motion-safe:zoom-in-75 motion-safe:fade-in motion-safe:duration-500">
          <div className="flex h-44 w-44 flex-col items-center justify-center rounded-full border-4 border-foreground">
            <Text color="secondary">Level</Text>
            <Text type="display-1" hasTabularNumbers>
              {now.level}
            </Text>
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <Heading level={2}>{rank ? `You're now ${/^[AEIOU]/.test(rankOf(now.level)) ? "an" : "a"} ${rankOf(now.level)}` : "Level up"}</Heading>
          <Text color="secondary">
            {minutesFor(now.level) / 60} {now.level === 1 ? "hour" : "hours"} of practice behind you.
          </Text>
        </div>
        <Button label="Continue" variant="primary" size="lg" onClick={next} />
      </div>
    </Dialog>
  );
}
