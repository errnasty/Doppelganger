"use client";

import { count } from "@/lib/ui/count";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Brain, Check, RotateCcw, Wand2 } from "lucide-react";
import { Hint } from "@/components/start/hint";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { NoCards } from "@/modules/mind/components/study/no-cards";
import { buzz, sendOff } from "@/lib/ui/motion";
import { cn } from "@/lib/utils";
import { toast } from "@/lib/toast";
import { GRADES } from "@/modules/mind/lib/srs/sm2";
import {
  gradeCardAction,
  rewriteLeechAction,
  type DueCard,
  type LeechCard,
} from "@/modules/mind/actions/review";
import { useActiveClock } from "@/modules/mind/lib/activity/use-active-clock";
import { enqueueGrade, flushGrades, pendingGradeCount } from "@/modules/mind/lib/offline/grade-queue";

export function ReviewView({
  cards,
  total,
  due,
  scopeLabel,
  leeches = [],
  onComplete,
}: {
  cards: DueCard[];
  total: number;
  /** True number of cards due (the session only loads the first ~50). */
  due: number;
  /** When set, this session is scoped to a folder/note ("study this folder"). */
  scopeLabel?: string | null;
  /** Repeatedly-failed cards surfaced for rewriting. */
  leeches?: LeechCard[];
  /** Embedded (Today's Session) mode: called with the count reviewed when the
   *  queue empties, instead of showing the standalone "load next batch" state. */
  onComplete?: (reviewedCount: number) => void;
}) {
  const router = useRouter();
  const [queue, setQueue] = useState<DueCard[]>(cards);
  const [showAnswer, setShowAnswer] = useState(false);
  const [reviewed, setReviewed] = useState(0);
  /** Graded since the server last counted what's due. */
  const [uncounted, setUncounted] = useState(0);
  /** Passed cards an answer already on its way may still list as due. */
  const passed = useRef(new Set<string>());
  const [, startTransition] = useTransition();

  // In embedded mode, hand control back to the session runner once the queue is
  // empty rather than rendering the standalone empty state. Effect (not during
  // render) so we never setState-in-render on the parent.
  const current0 = queue[0];
  useEffect(() => {
    if (onComplete && !current0) onComplete(reviewed);
    // reviewed intentionally omitted: fire once when the queue empties, not on
    // every counter tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onComplete, current0]);

  // The server sends a fresh batch after every grade, and for "Load next
  // batch". It only fills an empty queue: replacing one mid-session would drop
  // the failed cards waiting at the back for another try.
  useEffect(() => {
    setQueue((q) => (q.length ? q : cards.filter((c) => !passed.current.has(c.id))));
    setUncounted(0);
  }, [cards]);
  function loadMore() {
    passed.current.clear();
    router.refresh();
  }

  const current = queue[0];
  // Time on each card: taken (and so reset) at every grade.
  const cardRef = useRef<HTMLDivElement>(null);
  const clockRef = useActiveClock(current ? "review" : null);
  const remainingDue = Math.max(queue.length, due - uncounted);

  // Anki-style keyboard review: Space/Enter reveals the answer, 1–4 grades.
  // Keeps the whole session hands-on-keyboard — no mouse round-trips between
  // cards. Skips inputs and modifier chords so global shortcuts stay intact.
  useEffect(() => {
    if (!current) return;
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (
        t instanceof HTMLElement &&
        (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)
      ) {
        return;
      }
      if (!showAnswer && (e.key === " " || e.key === "Enter")) {
        e.preventDefault();
        setShowAnswer(true);
        return;
      }
      if (showAnswer && /^[1-4]$/.test(e.key)) {
        e.preventDefault();
        grade(GRADES[Number(e.key) - 1].quality);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, showAnswer]);

  // Flush grades queued while offline: on mount, whenever we reconnect, and on
  // an interval. The interval matters because a grade can fail to sync for
  // reasons other than true connectivity (a transient server error) — that
  // case never fires a browser "online" event, so without polling the queue
  // would sit stuck until the next full page load.
  useEffect(() => {
    async function flush() {
      if (pendingGradeCount() === 0 || !navigator.onLine) return;
      const n = await flushGrades(gradeCardAction);
      if (n > 0) {
        toast.success(`Synced ${n} offline review${n === 1 ? "" : "s"}`);
        router.refresh();
      }
    }
    void flush();
    window.addEventListener("online", flush);
    const interval = window.setInterval(flush, 45_000);
    return () => {
      window.removeEventListener("online", flush);
      window.clearInterval(interval);
    };
  }, [router]);

  function grade(quality: number) {
    if (!current) return;
    const card = current;
    const lapse = quality < 3;
    sendOff(cardRef.current, lapse ? "left" : "right");
    buzz();
    const seconds = clockRef.current?.take(Date.now());
    const reviewId = crypto.randomUUID();
    // Anki-style relearning: a failed card goes to the BACK of the session for
    // an immediate same-day retry (the server still schedules it for
    // tomorrow). Only successful grades count toward the session tally.
    setQueue((q) => (lapse ? [...q.slice(1), card] : q.slice(1)));
    setShowAnswer(false);
    if (!lapse) {
      passed.current.add(card.id);
      setReviewed((n) => n + 1);
      setUncounted((n) => n + 1);
    }
    startTransition(async () => {
      try {
        const r = await gradeCardAction({ id: card.id, quality, seconds, reviewId });
        if (!r.ok) {
          // Server rejected the grade — put the card back so it isn't silently
          // lost from the session, and undo the optimistic counters.
          setQueue((q) => [card, ...q.filter((c) => c.id !== card.id)]);
          if (!lapse) {
            passed.current.delete(card.id);
            setReviewed((n) => Math.max(0, n - 1));
            setUncounted((n) => Math.max(0, n - 1));
          }
          setShowAnswer(true);
          toast.error(r.error);
        }
      } catch (err) {
        // Keep the optimistic advance and queue the grade regardless of why the
        // request failed — it's safer to retry later than to lose the review.
        // Only claim "offline" when the browser actually reports no
        // connectivity; a real server-side error gets an honest message
        // instead, since reconnecting won't fix it and the "offline" label
        // would leave the user waiting on a sync that isn't coming.
        enqueueGrade(card.id, quality, reviewId, seconds);
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          toast.info("Offline — review saved, will sync when you're back online");
        } else {
          console.warn("gradeCardAction failed while online:", err instanceof Error ? err.message : err);
          toast.error("Couldn't reach the server — review saved locally, will keep retrying");
        }
      }
    });
  }

  if (total === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center px-6">
        <NoCards />
      </div>
    );
  }

  if (!current) {
    // Embedded in Today's Session: the runner advances via onComplete; render
    // nothing here so the standalone empty state doesn't flash.
    if (onComplete) return null;
    // We only load the first ~50 due cards per session; if more remain due,
    // don't claim "all caught up" — invite loading the next batch.
    const moreDue = remainingDue > 0;
    return (
      <div className="flex h-full flex-col">
        <div className="min-h-0 flex-1">
          <Empty
            title={moreDue ? "Batch done" : "All caught up"}
            body={
              moreDue
                ? `You reviewed ${count(reviewed, "card")}. ${remainingDue} more are due.`
                : reviewed > 0
                  ? `You reviewed ${count(reviewed, "card")}. Nothing else is due right now.`
                  : "Nothing is due right now."
            }
            action={
              <Button variant="outline" onClick={loadMore} className="gap-1.5">
                <RotateCcw className="h-3.5 w-3.5" /> {moreDue ? "Load next batch" : "Check again"}
              </Button>
            }
          />
        </div>
        <LeechPanel leeches={leeches} />
      </div>
    );
  }

  return (
    <div className="mx-auto flex h-full max-w-2xl flex-col">
      <div className="flex items-center justify-between gap-3 border-b border-border px-6 py-4">
        <div className="min-w-0">
          <h1 className="editorial-display m-0 text-2xl leading-8 flex items-center gap-2">
            Review
          </h1>
          {scopeLabel && <p className="mt-1 truncate text-sm text-muted-foreground">{scopeLabel}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span
            className="rounded-full px-2.5 py-1 text-2xs tabular-nums"
            style={{ color: "hsl(var(--brand))", background: "hsl(var(--brand) / 0.08)" }}
          >
            {remainingDue} due
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-8">
        <Hint id="study" className="w-full" />
        <div
          key={`${current.id}-${showAnswer}`}
          ref={cardRef}
          className={cn(
            "w-full rounded-xl border border-border bg-card p-6 shadow-sm",
            showAnswer ? "motion-safe:animate-flip" : "motion-safe:animate-pop",
          )}
        >
          {current.itemTitle && (
            <div className="editorial-eyebrow mb-3">{current.itemTitle}</div>
          )}
          <div className="editorial-display text-xl font-medium leading-snug">{current.question}</div>
          {showAnswer && (
            <div className="mt-4 border-t border-border pt-4 text-body leading-relaxed text-foreground/90">
              {current.answer}
            </div>
          )}
        </div>

        {!showAnswer ? (
          <Button data-tour="show-answer" onClick={() => setShowAnswer(true)} className="gap-1.5">
            <Check className="h-4 w-4" /> Show answer
            <kbd className="ml-1 hidden rounded border border-border/50 bg-background/20 px-1 text-2xs font-medium sm:inline">
              space
            </kbd>
          </Button>
        ) : (
          <div data-tour="grades" className="flex w-full justify-center gap-2">
            {GRADES.map((g, i) => (
              <Button
                key={g.label}
                variant="outline"
                onClick={() => grade(g.quality)}
                className={cn(
                  "flex-1 max-w-[120px] gap-1.5",
                  g.label === "Again" && "hover:border-destructive hover:text-destructive",
                  g.label === "Easy" && "hover:border-success hover:text-success",
                )}
              >
                <kbd className="hidden rounded border border-border bg-muted px-1 text-2xs font-medium text-muted-foreground sm:inline">
                  {i + 1}
                </kbd>
                {g.label}
              </Button>
            ))}
          </div>
        )}
      </div>
      <LeechPanel leeches={leeches} />
    </div>
  );
}

/**
 * Cards failed 4+ times are "leeches": almost always badly formulated, and
 * they eat review time forever if left alone. Surface them with a one-click
 * AI rewrite that resets the card's scheduling as a fresh formulation.
 */
function LeechPanel({ leeches }: { leeches: LeechCard[] }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  if (leeches.length === 0) return null;

  async function rewrite(id: string) {
    setBusyId(id);
    try {
      const r = await rewriteLeechAction(id);
      if (r.ok) {
        toast.success("Card rewritten — it's back in today's queue as a fresh card");
        router.refresh();
      } else {
        toast.error(r.error);
      }
    } catch (err) {
      toast.failure(err, "Couldn't rewrite card");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="border-t border-border px-6 py-4">
      <div className="mb-2 flex items-baseline justify-between">
        <span className="editorial-eyebrow">
          {count(leeches.length, "card")} you keep failing
        </span>
        <span className="text-xs text-muted-foreground">
          Rewriting makes a sharper card and starts it over
        </span>
      </div>
      <ul className="space-y-1.5">
        {leeches.slice(0, 5).map((l) => (
          <li
            key={l.id}
            className="flex items-center gap-3 rounded-md border border-border bg-card px-3 py-2"
          >
            <span className="min-w-0 flex-1 truncate text-note" title={l.question}>
              {l.question}
            </span>
            <span className="shrink-0 text-xs text-destructive/80">
              ×{l.lapses}
            </span>
            <Button
              size="sm"
              variant="outline"
              className="h-7 gap-1 px-2 text-xs"
              disabled={busyId !== null}
              onClick={() => rewrite(l.id)}
            >
              {busyId === l.id ? (
                <Spinner className="h-3 w-3" />
              ) : (
                <Wand2 className="h-3 w-3" />
              )}
              Rewrite
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Empty({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
      <Brain className="h-10 w-10 text-muted-foreground/40" />
      <div className="editorial-display text-2xl">{title}</div>
      <p className="max-w-sm text-sm text-muted-foreground">{body}</p>
      {action}
    </div>
  );
}
