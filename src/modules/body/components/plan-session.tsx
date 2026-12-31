"use client";

import Link from "next/link";
import { Check, Watch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { Planning } from "@/lib/vitals/types";
import { jump } from "@/modules/body/lib/plan/limits";
import { isWeightOpen } from "@/modules/body/lib/plan/equipment";
import type { Item, Own } from "@/modules/body/lib/plan/rules";
import { amount, restOf, sizesOf, sourceOf, titleOf, whenIs } from "@/modules/body/lib/plan/words";
import { BodyFigure, partsOf } from "./body-figure";

type Props = { item: Item; today: string; load: Planning["load"]; hasWatch: boolean; adding: boolean; onAsk: (text: string) => void; onAdd: () => void };

/** One session: what it is, how much of each exercise, and the ways to start it. */
export function PlanSession({ item, today, load, hasWatch, adding, onAsk, onAdd }: Props) {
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
              <span className="flex min-w-0 flex-col">
                {e.label}
                {restOf(e) && <span className="text-sm text-muted-foreground">{restOf(e)}</span>}
              </span>
              <span className="shrink-0 font-semibold tabular-nums">{amount(e)}</span>
            </li>
          ))}
        </ul>
      )}
      {own && item.status === null && own.exercises.some(isWeightOpen) && <p className="text-sm text-muted-foreground">Without a weight shown, pick one you could lift 2 more times. Log it, and the next plan goes by it.</p>}
      {warning && <p className="text-sm text-warning">{warning}</p>}
      {item.href ? (
        <div>
          <Button asChild variant="outline">
            <Link href={item.href}>Open the workout</Link>
          </Button>
        </div>
      ) : item.status === "missed" ? (
        item.own && (
          <div className="flex flex-wrap gap-2">
            {own && <AddRun session={own} hasWatch={hasWatch} />}
            <Button variant="outline" onClick={() => onAsk(`I missed ${titleOf(item)}. Fit it into the days that are left.`)}>
              Fit it in later
            </Button>
          </div>
        )
      ) : (
        own && <Ways session={own} today={today} hasWatch={hasWatch} adding={adding} onAdd={onAdd} />
      )}
    </article>
  );
}

/** Without a watch, a run is only known of from its file. */
function AddRun({ session, hasWatch }: { session: Own; hasWatch: boolean }) {
  if (hasWatch || session.kind !== "run") return null;
  return (
    <Button asChild variant="outline">
      <Link href="/body/activities/upload">Add the run</Link>
    </Button>
  );
}

function Ways({ session, today, hasWatch, adding, onAdd }: { session: Own; today: string; hasWatch: boolean; adding: boolean; onAdd: () => void }) {
  if (!hasWatch && session.kind === "run") {
    return session.day > today ? null : (
      <div>
        <AddRun session={session} hasWatch={hasWatch} />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2 [&>*]:h-11 [&>*]:flex-1">
        {hasWatch &&
          (session.watch === "sent" ? (
            <p role="status" className="flex items-center justify-center gap-2 rounded-md border border-border text-sm text-muted-foreground">
              <Check aria-hidden className="h-4 w-4 text-brand" /> On Garmin
            </p>
          ) : (
            <Button variant="outline" disabled={adding} onClick={onAdd}>
              {adding ? <Spinner className="h-4 w-4" /> : <Watch />}
              {adding ? "Adding" : session.watch === "old" ? "Update Garmin" : "Add to Garmin"}
            </Button>
          ))}
        {session.kind !== "run" && (
          <Button asChild variant="brand">
            <Link href={`/body/gym/new?plan=${session.day}`}>Start</Link>
          </Button>
        )}
      </div>
      {session.watch === "old" && !adding && <p className="text-sm text-muted-foreground">Garmin still has the earlier version.</p>}
    </div>
  );
}
