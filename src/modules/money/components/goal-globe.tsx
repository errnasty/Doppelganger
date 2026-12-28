"use client";

import { useEffect, useState } from "react";
import { Card } from "@astryxdesign/core/Card";
import { Text } from "@astryxdesign/core/Text";
import { Meter } from "@/components/meter";
import { SymbolArt, useSymbolArt } from "@/components/symbols/symbol-art";
import { lastSeen } from "@/lib/ui/seen";
import { money } from "@/modules/money/format";
import { paceOf } from "@/modules/money/lib/goals";
import type { Goal } from "@/modules/money/store";

/** How far a goal is: a globe that fills from where it was last time, and the exact bar. */
export function GoalGlobe({ goal, today }: { goal: Goal; today: string }) {
  const { percent } = paceOf(goal, today);
  const symbols = useSymbolArt();
  // Known only in the browser, and only once this has been opened before.
  const [from, setFrom] = useState<number | null>(null);
  useEffect(() => setFrom((was) => was ?? lastSeen(`globe-${goal.id}`, percent) ?? 0), [goal.id, percent]);
  return (
    <Card padding={4}>
      <div className="flex flex-col gap-3">
        {symbols && (
          <div className="h-52">
            {from !== null && (
              <SymbolArt art={{ kind: "globe", from: from / 100, to: percent / 100 }} once={`globe-${goal.id}-${percent}`} className="h-full" />
            )}
          </div>
        )}
        <div className="flex items-baseline justify-between gap-3">
          <Text hasTabularNumbers>
            {money(goal.saved, goal.currency, true)} of {money(goal.target, goal.currency, true)}
          </Text>
          <Text color="secondary" hasTabularNumbers>
            {percent}%
          </Text>
        </div>
        <Meter label={`${goal.name}, saved so far`} value={percent} colour="var(--color-accent)" />
      </div>
    </Card>
  );
}
