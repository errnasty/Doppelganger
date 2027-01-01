"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Collapse } from "@/components/collapse";
import { cn } from "@/lib/utils";
import { PARTS, type Planning } from "@/lib/vitals/types";
import { LONGER, METHOD } from "@/modules/body/lib/plan/limits";
import { partName } from "./body-figure";

type Load = Planning["load"];
type Row = { label: string; value: string; note: string; watch?: boolean };

const range = (u: NonNullable<Load["hrv"]>) => `Usual ${Math.round(u.low)} to ${Math.round(u.high)}`;

/** The figures the plan's limits come from. */
function rows(load: Load): Row[] {
  const { longest_run_km: far, hrv, resting_hr: heart, sleep_h: sleep, easy_share: easy } = load;
  return [
    ...(far ? [{ label: "Longest run, 30 days", value: `${far} km`, note: `Next one up to ${Math.floor(far * LONGER * 10) / 10} km` }] : []),
    ...(easy === null ? [] : [{ label: "Easy running, 28 days", value: `${easy}%`, note: "Aim for about 80%", watch: easy < 70 }]),
    ...(hrv ? [{ label: "HRV, 7 days", value: `${Math.round(hrv.now)} ms`, note: range(hrv), watch: hrv.state === "low" }] : []),
    ...(heart ? [{ label: "Resting heart rate, 7 days", value: `${Math.round(heart.now)} bpm`, note: range(heart), watch: heart.state === "high" }] : []),
    ...(sleep ? [{ label: "Sleep, 7 days", value: `${sleep} h`, note: "A night, on average", watch: sleep < 6.5 }] : []),
  ];
}

/** One small row, which opens into the figures. */
export function PlanLoad({ load }: { load: Load }) {
  const [shown, setShown] = useState(false);
  const [open, setOpen] = useState(false);
  const known = rows(load);
  const watch = known.filter((r) => r.watch).length;
  const parts = PARTS.filter((p) => load.sets[p] || load.usual_sets[p]);
  return (
    <div>
      <h2>
        <button type="button" aria-expanded={shown} onClick={() => setShown(!shown)} className="flex min-h-11 w-full items-center justify-between gap-3 py-2 text-left text-muted-foreground transition-colors hover:text-foreground">
          Training load
          <span className="flex items-center gap-2">
            {watch > 0 && <span className="text-warning">{watch} to watch</span>}
            <ChevronDown aria-hidden className={cn("h-4 w-4 shrink-0 transition-transform", shown && "rotate-180")} />
          </span>
        </button>
      </h2>
      <Collapse open={shown}>
        <div className="mb-3 rounded-lg border border-border bg-card text-base">
          <dl className="divide-y divide-border">
            {known.map((r) => (
              <div key={r.label} className="flex items-center justify-between gap-3 px-4 py-3">
                <dt>{r.label}</dt>
                <dd className="flex shrink-0 flex-col items-end">
                  <span className="font-semibold tabular-nums">{r.value}</span>
                  <span className={cn("text-sm", r.watch ? "text-warning" : "text-muted-foreground")}>{r.note}</span>
                </dd>
              </div>
            ))}
            {parts.length > 0 && (
              <div className="px-4 py-3">
                <dt>
                  Sets, 7 days <span className="text-sm text-muted-foreground">(usual week)</span>
                </dt>
                <dd className="mt-1.5 grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
                  {parts.map((p) => (
                    <span key={p} className="flex justify-between gap-2">
                      {partName(p)}
                      <span className="tabular-nums">
                        <span className="font-semibold">{load.sets[p] ?? 0}</span> <span className="text-muted-foreground">({Math.round(load.usual_sets[p] ?? 0)})</span>
                      </span>
                    </span>
                  ))}
                </dd>
              </div>
            )}
          </dl>
          <div className={cn((known.length > 0 || parts.length > 0) && "border-t border-border")}>
            <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-2 text-left hover:bg-accent">
              Limits and sources
              <ChevronDown aria-hidden className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
            </button>
            <Collapse open={open}>
              <ul className="divide-y divide-border border-t border-border">
                {METHOD.map((m) => (
                  <li key={m.rule} className="px-4 py-3">
                    <p>{m.rule}</p>
                    <p className="text-sm text-muted-foreground">{m.detail}</p>
                    <a href={m.href} target="_blank" rel="noreferrer" className="tap-area text-sm text-muted-foreground underline decoration-border underline-offset-4 hover:decoration-current">
                      {m.source}
                    </a>
                  </li>
                ))}
              </ul>
              <p className="border-t border-border px-4 py-3 text-sm text-muted-foreground">
                The studies back each rule. The exact sets and weights are this app’s own cautious choice. They lower the risk of injury but can’t rule it out: if something hurts, stop and have it looked at.
              </p>
            </Collapse>
          </div>
        </div>
      </Collapse>
    </div>
  );
}
