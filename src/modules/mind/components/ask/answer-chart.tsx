"use client";

import Link from "next/link";
import { BarChart } from "@/components/charts/bar-chart";
import { LineChart } from "@/components/charts/line-chart";
import { AREAS } from "@/lib/about/areas";
import type { AnswerChart as Chart } from "@/modules/mind/lib/ai/ask/charts";

const TAB = { body: "body", skills: "home", study: "mind", money: "money" } as const;

/** The person's own figures under an answer, in the colour of the tab they come from. */
export default function AnswerChart({ chart: { title, area, bars, points } }: { chart: Chart }) {
  return (
    <section data-tab={TAB[area]} aria-label={title} className="rounded-lg border border-border bg-card p-4">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-medium">{title}</h3>
        <Link href={AREAS[area].href} className="tap-area shrink-0 text-xs text-muted-foreground underline decoration-border underline-offset-4 hover:decoration-current">
          Open {AREAS[area].label === "Money totals" ? "Money" : AREAS[area].label}
        </Link>
      </div>
      {bars ? (
        <BarChart title={title} bars={points} empty="Nothing recorded yet." />
      ) : (
        <LineChart title={title} points={points.map((p) => ({ date: p.day, value: p.value, label: p.label }))} />
      )}
    </section>
  );
}
