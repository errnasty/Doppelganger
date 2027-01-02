"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Text } from "@astryxdesign/core/Text";
import { Collapse } from "@/components/collapse";
import { cn } from "@/lib/utils";
import { fullDay } from "@/lib/days";
import type { World } from "@/lib/vitals/types";
import type { Part } from "@/modules/home/lib/world/compare";
import { topShare } from "@/modules/home/lib/world/ranks";
import { labelOf, LIFTS, missing, PARTS, say } from "@/modules/home/lib/world/words";
import { RankBadge } from "./rank-badge";

/** One of the three parts: its rank, and when opened every figure behind it. */
export function RankPart({ part, body }: { part: Part; body: World | null }) {
  const [open, setOpen] = useState(false);
  const { name, about, colour } = PARTS[part.id];
  const { rank, share, points, measures, next } = part;
  const lacking = rank ? null : missing(part.id, body);
  const goal = next && say(next, body);
  const old = part.id === "strength" && rank ? body?.lifts_as_of : null;
  const unlogged = part.id === "strength" && rank ? LIFTS.filter((id) => !measures.some((m) => m.id === id)) : [];
  return (
    <li>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="group flex min-h-[4.5rem] w-full items-center gap-3 px-4 py-2 text-left">
        {rank ? (
          <RankBadge rank={rank.id} className="h-11 w-11" />
        ) : (
          <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: colour }} />
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col">
          <Text weight="semibold">{name}</Text>
          <Text type="supporting" color="secondary">
            {lacking ? lacking.text : [rank!.name, about].filter(Boolean).join(" · ")}
          </Text>
          {old && <Text type="supporting" color="secondary">Last lift {fullDay(old)}</Text>}
        </span>
        {rank && (
          <span className="flex shrink-0 flex-col items-end">
            <Text weight="semibold" hasTabularNumbers>{points}</Text>
            <Text type="supporting" color="secondary" hasTabularNumbers>{topShare(share!)}</Text>
          </span>
        )}
        <ChevronDown aria-hidden className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:text-foreground", open && "rotate-180")} />
      </button>
      <Collapse open={open}>
        <div className="flex flex-col gap-3 px-4 pb-4">
          {measures.length > 0 && (
            <dl className="flex flex-col divide-y divide-border">
              {measures.map((m) => {
                const { label, value, note } = say(m, body);
                return (
                  <div key={m.id} className="flex items-baseline justify-between gap-4 py-2.5">
                    <dt className="flex min-w-0 flex-col">
                      <Text>{label}</Text>
                      {note && <Text type="supporting" color="secondary">{note}</Text>}
                    </dt>
                    <dd className="flex shrink-0 flex-col items-end">
                      <Text weight="semibold" hasTabularNumbers>{value}</Text>
                      <Text type="supporting" color="secondary" hasTabularNumbers>{m.share === null ? "Not compared" : `${topShare(m.share)}${m.estimated ? ", estimated" : ""}`}</Text>
                    </dd>
                  </div>
                );
              })}
              {unlogged.map((id) => (
                <div key={id} className="flex items-baseline justify-between gap-4 py-2.5">
                  <dt><Text color="secondary">{labelOf(id)}</Text></dt>
                  <dd className="shrink-0"><Text type="supporting" color="secondary">{old ? "None" : "None in 12 weeks"}</Text></dd>
                </div>
              ))}
            </dl>
          )}
          {goal && (
            <div className="flex items-center gap-3 rounded-md bg-muted px-3 py-2">
              <RankBadge rank={next.rank.id} className="h-9 w-9" />
              <span className="flex min-w-0 flex-1 flex-col">
                <Text type="supporting" color="secondary">Next: {next.rank.name}</Text>
                <Text>{goal.label}</Text>
              </span>
              <Text weight="semibold" hasTabularNumbers className="shrink-0">{goal.value}</Text>
            </div>
          )}
          {lacking && <Button label={lacking.action} variant="secondary" href={lacking.href} className="self-start" />}
        </div>
      </Collapse>
    </li>
  );
}
