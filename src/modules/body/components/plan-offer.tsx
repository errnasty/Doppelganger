"use client";

import { ShieldCheck, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { Proposal } from "@/modules/body/lib/plan/planner";
import type { Own } from "@/modules/body/lib/plan/rules";
import { amount, lasting, restOf, whenIs } from "@/modules/body/lib/plan/words";

type Props = {
  found: Proposal;
  /** Made while they were away, and not an answer to something just asked. */
  waiting: boolean;
  now: Map<string, Own>;
  today: string;
  busy: boolean;
  /** Accepting it also adds its sessions to Garmin. */
  garmin: boolean;
  problem: string | null;
  onUse: () => void;
  onKeep: () => void;
};

/** What the AI would change, why, and what the app held it back from. The plan stays as it is until they accept it. */
export function PlanOffer({ found, waiting, now, today, busy, garmin, problem, onUse, onKeep }: Props) {
  const { answer, changes, limits } = found;
  return (
    <div className="space-y-3 motion-safe:animate-appear">
      <p className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Sparkles aria-hidden className="h-3 w-3 text-brand" /> {waiting ? "Suggested change" : "Answer"}
      </p>
      <p className="prose-article text-body leading-relaxed">{answer}</p>
      {limits.length > 0 && (
        <ul aria-label="Safety limits" className="space-y-1.5">
          {limits.map((l) => (
            <li key={l} className="flex gap-2 text-sm text-muted-foreground">
              <ShieldCheck aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
              {l}
            </li>
          ))}
        </ul>
      )}
      {changes.length > 0 && (
        <div role="group" aria-label="Suggested changes" className="space-y-4 rounded-lg border border-border bg-card p-4">
          <ul className="space-y-4">
            {changes.map(({ day, session }) => {
              const was = now.get(day);
              return (
                <li key={day} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 font-semibold">
                      {whenIs(day, today)}: {session?.title ?? "Rest"}
                    </span>
                    {session && <span className="shrink-0 font-semibold tabular-nums">{lasting(session.minutes)}</span>}
                  </div>
                  {was && (
                    <p className="text-sm text-muted-foreground">
                      <del>
                        <span className="sr-only">Was: </span>
                        {was.title}, {lasting(was.minutes)}
                      </del>
                    </p>
                  )}
                  {session && session.exercises.length > 0 && (
                    <ul className="space-y-0.5 pt-1 text-sm">
                      {session.exercises.map((e) => (
                        <li key={e.exercise} className="flex justify-between gap-3">
                          <span className="min-w-0">{e.label}</span>
                          <span className="flex shrink-0 flex-col items-end tabular-nums text-muted-foreground">
                            {amount(e)}
                            {restOf(e) && <span className="text-xs">{restOf(e)}</span>}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
          {problem && (
            <p role="alert" className="text-sm text-destructive">
              {problem}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="brand" disabled={busy} onClick={onUse}>
              {busy && <Spinner className="h-3.5 w-3.5" />}
              {garmin ? "Add to plan and Garmin" : "Use this"}
            </Button>
            <Button variant="ghost" disabled={busy} onClick={onKeep}>
              Keep mine
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
