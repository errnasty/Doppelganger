"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Check, Watch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { explainFailure } from "@/lib/problems/browser";
import { buzz } from "@/lib/ui/motion";
import type { Planning } from "@/lib/vitals/types";
import { jump } from "@/modules/body/lib/plan/limits";
import type { Item, Own } from "@/modules/body/lib/plan/rules";
import { amount, sizesOf, sourceOf, titleOf, whenIs } from "@/modules/body/lib/plan/words";
import { sendToWatch } from "@/modules/body/plan-actions";
import { BodyFigure, partsOf } from "./body-figure";

type Props = { item: Item; today: string; load: Planning["load"]; hasWatch: boolean; onAsk: (text: string) => void };

/** One session: what it is, how much of each exercise, and the ways to start it. */
export function PlanSession({ item, today, load, hasWatch, onAsk }: Props) {
  const own = item.own ? item.session : null;
  const warning = item.own || item.status ? null : jump(item.planned, load);
  const parts = own ? partsOf(own.exercises) : [];
  return (
    <article data-row={own ? `plan-${item.day}` : undefined} className="relative flex flex-col gap-4">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="editorial-display text-2xl [overflow-wrap:anywhere]">{titleOf(item)}</h3>
          <p className="text-muted-foreground">{[whenIs(item.day, today), ...sizesOf(item)].join(" · ")}</p>
          <p className="text-sm text-muted-foreground">{sourceOf(item)}</p>
        </div>
        {parts.length > 0 && <BodyFigure parts={parts} className="h-28 shrink-0" />}
      </div>
      {own && own.exercises.length > 0 && (
        <ul className="flex flex-col gap-2.5">
          {own.exercises.map((e) => (
            <li key={e.exercise} className="flex items-baseline justify-between gap-3">
              <span className="min-w-0">{e.label}</span>
              <span className="shrink-0 font-semibold tabular-nums">{amount(e)}</span>
            </li>
          ))}
        </ul>
      )}
      {warning && <p className="text-sm text-warning">{warning}</p>}
      {item.href ? (
        <div>
          <Button asChild variant="outline">
            <Link href={item.href}>Open the workout</Link>
          </Button>
        </div>
      ) : item.status === "missed" ? (
        item.own && (
          <div>
            <Button variant="outline" onClick={() => onAsk(`I missed ${titleOf(item)}. Fit it into the days that are left.`)}>
              Fit it in later
            </Button>
          </div>
        )
      ) : (
        own && <Ways session={own} hasWatch={hasWatch} />
      )}
    </article>
  );
}

function Ways({ session, hasWatch }: { session: Own; hasWatch: boolean }) {
  const [pending, start] = useTransition();
  const [problem, setProblem] = useState<string | null>(null);
  const sent = session.watch === "sent";
  if (!hasWatch && session.kind === "run") return null;
  function send() {
    setProblem(null);
    start(async () => {
      const result = await sendToWatch(session.day).catch((err) => ({ ok: false as const, error: explainFailure("Sending it to your watch", err) }));
      if (result.ok) buzz();
      else setProblem(result.error);
    });
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2 [&>*]:h-11 [&>*]:flex-1">
        {hasWatch &&
          (sent ? (
            <p role="status" className="flex items-center justify-center gap-2 rounded-md border border-border text-sm text-muted-foreground">
              <Check aria-hidden className="h-4 w-4 text-brand" /> On your watch
            </p>
          ) : (
            <Button variant="outline" disabled={pending} onClick={send}>
              {pending ? <Spinner className="h-4 w-4" /> : <Watch />}
              {pending ? "Sending" : session.watch === "old" ? "Send again" : "Send to watch"}
            </Button>
          ))}
        {session.kind !== "run" && (
          <Button asChild variant="brand">
            <Link href={`/body/gym/new?plan=${session.day}`}>Start</Link>
          </Button>
        )}
      </div>
      {session.watch === "old" && !pending && <p className="text-sm text-muted-foreground">Your watch still has the earlier version.</p>}
      {problem && (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
    </div>
  );
}
