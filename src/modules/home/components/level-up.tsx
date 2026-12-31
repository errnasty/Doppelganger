"use client";

import { useEffect, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Dialog } from "@astryxdesign/core/Dialog";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { SymbolArt } from "@/components/symbols/symbol-art";
import { buzz } from "@/lib/ui/motion";
import { seeLevels } from "@/modules/home/actions";
import { minutesFor, rankOf, startsRank } from "@/modules/home/lib/levels";
import type { LevelUp } from "@/modules/home/store";
import "./level-up.css";

/** The rare full-screen moment. Several skills levelling up together share it. */
export function LevelUpMoment({ levels }: { levels: LevelUp[] }) {
  // Kept from the first render: marking them seen refreshes the page beneath.
  const [shown] = useState(levels);
  const [open, setOpen] = useState(shown.length > 0);
  const [now] = shown;

  function close() {
    setOpen(false);
    void seeLevels().catch((err) => console.error("level-up:", err));
  }

  if (!open || !now) return null;
  if (shown.length > 1) {
    return (
      <Moment label={`${shown.length} skills levelled up`} onClose={close}>
        <Heading level={2}>{shown.length} skills levelled up</Heading>
        <ul className="flex w-full max-w-xs flex-col gap-3 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500">
          {shown.map((l) => (
            <li key={l.skillId} className="flex items-baseline justify-between gap-3">
              <Text weight="semibold">{l.name}</Text>
              <Text hasTabularNumbers>
                {startsRank(l.level) && `${rankOf(l.level)} · `}Level {l.level}
              </Text>
            </li>
          ))}
        </ul>
      </Moment>
    );
  }
  const rank = startsRank(now.level);
  return (
    <Moment label={`${now.name} reached level ${now.level}`} onClose={close}>
        <Text color="secondary">{now.name}</Text>
        <SymbolArt art={{ kind: "level", level: now.level }} className="h-64 max-w-sm">
          <RingedLevel level={now.level} />
        </SymbolArt>
        <div className="flex flex-col gap-1">
          <Heading level={2}>{rank ? `You're now ${/^[AEIOU]/.test(rankOf(now.level)) ? "an" : "a"} ${rankOf(now.level)}` : `Level ${now.level}`}</Heading>
          <Text color="secondary">
            {rank && `Level ${now.level}. `}
            {minutesFor(now.level) / 60} {now.level === 1 ? "hour" : "hours"} of practice behind you.
          </Text>
        </div>
    </Moment>
  );
}

/** Without symbol art: the old level rolls away as the ring closes. */
function RingedLevel({ level }: { level: number }) {
  return (
    <div aria-hidden className="relative flex h-44 w-44 flex-col items-center justify-center">
      <Ring />
      <Text color="secondary">Level</Text>
      <span className="relative block overflow-hidden px-2">
        <span className="block level-new">
          <Text type="display-1" hasTabularNumbers>
            {level}
          </Text>
        </span>
        <span className="absolute inset-0 hidden text-center level-old">
          <Text type="display-1" hasTabularNumbers>
            {level - 1}
          </Text>
        </span>
      </span>
    </div>
  );
}

/** The way to the next level, filling up. */
function Ring() {
  const circle = { cx: 88, cy: 88, r: 84, fill: "none", strokeWidth: 6 };
  return (
    <svg aria-hidden viewBox="0 0 176 176" className="absolute inset-0 -rotate-90">
      <circle {...circle} stroke="var(--color-border)" />
      <circle {...circle} stroke="var(--color-accent)" strokeLinecap="round" pathLength={1} className="level-ring" />
    </svg>
  );
}

/** One thing said on the whole screen, until it is closed. */
export function Moment({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => buzz([18, 70, 30]), []);
  return (
    <Dialog isOpen variant="fullscreen" aria-label={label} onOpenChange={(open) => !open && onClose()}>
      <div className="flex h-full min-h-[80dvh] flex-col items-center justify-center gap-6 text-center">
        {children}
        <Button label="Continue" variant="primary" size="lg" onClick={onClose} />
      </div>
    </Dialog>
  );
}
