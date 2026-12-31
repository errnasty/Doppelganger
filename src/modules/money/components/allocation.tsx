"use client";

import { useState } from "react";
import { Card } from "@astryxdesign/core/Card";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { SpentBar } from "@/modules/money/components/spent-bar";
import type { AllocationSlices } from "@/modules/money/world";

const BY = [
  { id: "type", label: "Type" },
  { id: "currency", label: "Currency" },
  { id: "holding", label: "Holding" },
] as const;

/** What everything is made of, three ways. By type, each bar carries a mark at its target. */
export function Allocation({ slices }: { slices: AllocationSlices }) {
  const [by, setBy] = useState<keyof AllocationSlices>("type");
  return (
    <Card padding={4}>
      <div className="flex flex-col gap-4">
        <SegmentedControl label="Allocation by" size="sm" layout="fill" value={by} onChange={(id) => setBy(id as typeof by)}>
          {BY.map((b) => (
            <SegmentedControlItem key={b.id} value={b.id} label={b.label} />
          ))}
        </SegmentedControl>
        <ul className="flex flex-col gap-4">
          {slices[by].map((s) => (
            <li key={s.name} className="flex flex-col gap-2">
              <span className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate">{s.name}</span>
                <span className="shrink-0 tabular-nums">
                  {s.target !== undefined && <span className="mr-3 text-sm text-muted-foreground">Target {s.target}%</span>}
                  <span className="font-semibold">{Math.round(s.share * 100)}%</span>
                </span>
              </span>
              <span className="relative block h-2">
                <span className="absolute inset-0 overflow-hidden rounded-sm bg-foreground/10">
                  <SpentBar name={`mix-${by}-${s.name}`} share={s.share} />
                </span>
                {s.target !== undefined && s.target > 0 && (
                  <span aria-hidden className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-foreground" style={{ left: `${s.target}%` }} />
                )}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
