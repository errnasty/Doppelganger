"use client";

import { useEffect, useState } from "react";
import { Card } from "@astryxdesign/core/Card";
import { Switch } from "@astryxdesign/core/Switch";
import { LineChart } from "@/components/charts/line-chart";
import { shortDay } from "@/lib/days";
import { setPreferences } from "@/lib/preferences/store";
import { usePreferences } from "@/lib/preferences/react";
import { Facts, type Fact } from "@/modules/money/components/facts";
import { percent, signed } from "@/modules/money/format";
import type { Fall } from "@/modules/money/lib/portfolio";
import type { Comparison } from "@/modules/money/world";

/** The return by day, beside a world index when that is switched on. */
export function ReturnCard({
  days,
  fall,
  currency,
  comparison,
}: {
  days: { date: string; return: number }[];
  fall: Fall | null;
  currency: string;
  /** Arrives after the rest. Null when there is nothing to compare with. */
  comparison: Promise<Comparison | null>;
}) {
  const { worldIndex } = usePreferences("layout");
  // Kept with what it answers, so that another range never shows the last one's figures.
  const [answer, setAnswer] = useState<{ to: typeof comparison; found: Comparison | null } | null>(null);
  useEffect(() => {
    let gone = false;
    const got = (found: Comparison | null) => gone || setAnswer({ to: comparison, found });
    // What arrives from the server can be waited for, but isn't a whole promise.
    void Promise.resolve(comparison).then(got, () => got(null));
    return () => {
      gone = true;
    };
  }, [comparison]);
  const found = answer?.to === comparison ? answer.found : undefined;

  const index = worldIndex ? found : null;
  const mine = days.at(-1)!.return;
  const theirs = index?.returns.at(-1);
  const waiting = worldIndex && found === undefined;
  const facts: Fact[] = [
    { label: <Mark kind="line">Your return</Mark>, value: percent(mine), change: mine, strong: true },
    ...(theirs !== undefined
      ? [
          { label: <Mark kind="dashes">World index</Mark>, value: percent(theirs), change: theirs },
          { label: "Value vs index", value: signed(index!.difference, currency, true), change: Math.round(index!.difference) },
        ]
      : waiting
        ? [
            { label: <Mark kind="dashes">World index</Mark>, value: "…" },
            { label: "Value vs index", value: "…" },
          ]
        : []),
    ...(fall ? [{ label: <Mark kind="shade">Largest fall</Mark>, value: `${percent(fall.share)}, ${shortDay(fall.from)} to ${shortDay(fall.to)}` }] : []),
  ];
  return (
    <Card padding={4}>
      <div className="flex flex-col gap-4">
        <LineChart
          title={theirs === undefined ? "Your return" : "Your return and the world index"}
          unit="%"
          points={days.map((d, i) => ({
            date: d.date,
            value: d.return * 100,
            label: index ? `You ${percent(d.return)}, index ${percent(index.returns[i])}` : percent(d.return),
          }))}
          other={index?.returns.map((r) => r * 100)}
          stretch={fall ?? undefined}
        />
        <Facts items={facts} />
        <Switch
          label="Compare with world index"
          labelPosition="start"
          labelSpacing="spread"
          description={worldIndex && found === null ? "Yahoo Finance has no prices for it right now." : "Vanguard FTSE All-World (VWRA), dividends included, in your currency."}
          value={worldIndex}
          onChange={(on) => setPreferences("layout", { worldIndex: on })}
        />
      </div>
    </Card>
  );
}

/** What a name stands for in the chart. */
function Mark({ kind, children }: { kind: "line" | "dashes" | "shade"; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2">
      <svg aria-hidden width={18} height={10} className="shrink-0">
        {kind === "shade" ? (
          <rect width={18} height={10} rx={2} fill="var(--color-text-secondary)" fillOpacity={0.22} />
        ) : (
          <line
            x1={0}
            x2={18}
            y1={5}
            y2={5}
            stroke={kind === "line" ? "var(--color-accent)" : "var(--color-text-secondary)"}
            strokeWidth={2}
            strokeDasharray={kind === "dashes" ? "4 3" : undefined}
          />
        )}
      </svg>
      {children}
    </span>
  );
}
