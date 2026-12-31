"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, Mic, Watch } from "lucide-react";
import { Scroller } from "@/components/scroller";
import { SymbolArt } from "@/components/symbols/symbol-art";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useDictation } from "@/components/use-dictation";
import { WhenBodyWakes } from "@/components/when-body-wakes";
import { explainFailure } from "@/lib/problems/browser";
import type { Result } from "@/lib/problems/action";
import { toast } from "@/lib/toast";
import { arrive } from "@/lib/ui/arrivals";
import { useArrivals } from "@/components/arrivals";
import { isEnter } from "@/lib/ui/keys";
import { buzz, isStill } from "@/lib/ui/motion";
import { sayWithUndo } from "@/lib/ui/undo";
import { cn } from "@/lib/utils";
import { formatRaceTime } from "@/modules/body/format";
import type { Added } from "@/modules/body/lib/plan/garmin";
import type { Proposal } from "@/modules/body/lib/plan/planner";
import { openOn } from "@/modules/body/lib/plan/rules";
import type { Change } from "@/modules/body/lib/plan/schema";
import { whenIs } from "@/modules/body/lib/plan/words";
import { askForPlan, keepPlan, putPlan } from "@/modules/body/plan-actions";
import type { PlanPage } from "@/modules/body/queries";
import { PlanLoad } from "./plan-load";
import { PlanOffer } from "./plan-offer";
import { PlanSession } from "./plan-session";
import { PlanWeek } from "./plan-week";

const STARTS = ["Push and legs tomorrow, in 1h 15m", "At home tomorrow, 30 minutes", "I slept badly, make it easier"];
const WEEK = "Plan my week";
const AGAIN = "Fit my plan to these goals";
/** Both are about the whole plan, and not one day they name. */
const isWhole = (text: string) => text === WEEK || text === AGAIN;

/** The two weeks from Garmin and the app together, and a place to ask for something else. */
export function PlanScreen({ data, late, goalsSaved = false }: { data: PlanPage; late: number | null; goalsSaved?: boolean }) {
  const router = useRouter();
  const { today, days, load, hasWatch, goals, suggestion } = data;
  const [open, setOpen] = useState(() => openOn(days, today));
  const [asked, setAsked] = useState<string | null>(null);
  const [found, setFound] = useState<Proposal | null>(suggestion);
  const [thinking, setThinking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const garmin = useGarmin();
  const [fitted, setFitted] = useState(false);
  const talk = useRef<HTMLDivElement>(null);
  // On every drawing: which day is open decides what is there to welcome.
  useArrivals({});

  const day = days.find((d) => d.day === open) ?? days[0];
  const now = useMemo(() => new Map(days.flatMap((d) => d.items.flatMap((i) => (i.own ? [[d.day, i.session] as const] : [])))), [days]);
  const week = days.findIndex((d) => d.day === day.day) >= 7 ? days.slice(7) : days.slice(0, 7);
  const left = hasWatch ? week.filter((d) => d.day >= today && d.items.some((i) => i.own && !i.status && i.session.watch !== "sent")).map((d) => d.day) : [];
  const empty = ![...now.keys()].some((d) => d >= today);

  useEffect(() => {
    if (thinking) talk.current?.scrollIntoView({ block: "start", behavior: isStill() ? "auto" : "smooth" });
  }, [thinking]);

  async function ask(text: string) {
    if (thinking || saving) return;
    setAsked(text);
    setInput("");
    setProblem(null);
    setThinking(true);
    const result = await askForPlan(isWhole(text) ? { week: true } : { text, pending: found?.changes.length ? found.changes : undefined }).catch((err) => ({
      ok: false as const,
      error: explainFailure("Changing the plan", err),
    }));
    setThinking(false);
    if (result.ok) {
      setFound(result.data);
      if (isWhole(text)) setFitted(true);
      // It's kept, so coming back to this screen has to find it.
      return startTransition(() => router.refresh());
    }
    // An earlier suggestion still stands, and what was asked is there to try again.
    setProblem(result.error);
    setInput((typed) => typed || (isWhole(text) ? "" : text));
  }

  async function put(changes: Change[]) {
    const result = await putPlan(changes).catch((err) => ({ ok: false as const, error: explainFailure("Saving the plan", err) }));
    return result.ok ? { ok: true as const, data: result.data } : result;
  }

  async function use() {
    if (!found) return;
    setSaving(true);
    setProblem(null);
    const { changes } = found;
    const result = await put(changes);
    setSaving(false);
    if (!result.ok) return setProblem(result.error);
    buzz();
    setFound(null);
    setAsked(null);
    const sessions = hasWatch ? changes.flatMap((c) => (c.session ? [c.day] : [])) : [];
    void garmin.add(sessions);
    const first = changes.find((c) => c.session) ?? changes[0];
    setOpen(first.day);
    talk.current?.closest("[data-scroller]")?.scrollTo({ top: 0, behavior: isStill() ? "auto" : "smooth" });
    arrive(`plan-${first.day}`);
    sayWithUndo("Plan changed", async () => {
      const back = await put(result.data.before);
      if (back.ok) void garmin.add(back.data.old);
      return back.ok ? { ok: true, data: [`plan-${first.day}`] } : back;
    });
  }

  async function keep() {
    setFound(null);
    setAsked(null);
    setProblem(null);
    const result = await keepPlan().catch((err) => ({ ok: false as const, error: explainFailure("Keeping your plan", err) }));
    if (!result.ok) setProblem(result.error);
  }

  const quiet = !asked && !found && !thinking;
  const starts = empty ? [WEEK, ...STARTS.slice(0, 2)] : goalsSaved && !fitted ? [AGAIN, ...STARTS.slice(0, 2)] : STARTS;
  const offer = found && !thinking && (
    <PlanOffer found={found} waiting={!asked} now={now} today={today} busy={saving} garmin={hasWatch && found.changes.some((c) => c.session)} problem={problem} onUse={() => void use()} onKeep={() => void keep()} />
  );
  // Without a goal there's nothing to plan for yet, so that comes first.
  const aimless = empty && !goals.saved && !goals.race && !goals.ippt;
  return (
    <div className="flex h-full flex-col">
      {late !== null && <WhenBodyWakes asked={late} />}
      <Scroller className="h-auto min-h-0 flex-1">
        <div className="mx-auto flex max-w-xl flex-col gap-7 px-4 pb-10 pt-6">
          <h1 className="sr-only">Training plan</h1>
          <div className="flex flex-col gap-3">
            <PlanWeek days={days} open={day.day} today={today} onOpen={setOpen} />
            {garmin.adding.length > 1 ? (
              <p role="status" className="flex h-11 items-center justify-center gap-2 text-sm text-muted-foreground">
                <Spinner className="h-4 w-4" /> Adding {garmin.adding.length} sessions to Garmin
              </p>
            ) : (
              // One that's open has a button of its own.
              !garmin.adding.length &&
              left.some((d) => d !== day.day) && (
                <Button variant="outline" className="h-11 w-full" onClick={() => void garmin.add(left)}>
                  <Watch /> {left.length === 1 ? "Add 1 session to Garmin" : `Add ${left.length} sessions to Garmin`}
                </Button>
              )
            )}
            {garmin.problem && (
              <p role="alert" className="text-sm text-destructive">
                {garmin.problem}
              </p>
            )}
          </div>
          {!asked && offer}
          {day.items.length ? (
            day.items.map((item, i) => <PlanSession key={`${day.day}-${i}`} item={item} today={today} load={load} hasWatch={hasWatch} adding={garmin.adding.includes(day.day)} onAsk={ask} onAdd={() => void garmin.add([day.day])} />)
          ) : (
            <div className="flex flex-col gap-1">
              <h3 className="editorial-display text-2xl">Nothing planned</h3>
              <p className="text-muted-foreground">{whenIs(day.day, today)}</p>
            </div>
          )}

          {aimless && <Goals goals={goals} />}
          <div ref={talk} className="scroll-mt-4 empty:hidden" aria-live="polite">
            {!asked && offer ? null : quiet ? (
              <ul className="flex flex-col gap-2">
                {starts.map((text) => (
                  <li key={text}>
                    <button type="button" onClick={() => void ask(text)} className="min-h-12 w-full rounded-xl border border-border px-4 py-2 text-left transition-colors hover:bg-accent">
                      {text}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex flex-col gap-5 border-t border-border pt-6">
                {asked && <p className="max-w-[85%] self-end rounded-2xl rounded-br-md bg-brand/10 px-4 py-2.5 [overflow-wrap:anywhere]">{asked}</p>}
                {thinking && (
                  <div role="status" className="flex flex-col items-center gap-2">
                    <SymbolArt art={{ kind: "thinking", tabs: ["body"] }} className="h-44 max-w-72" />
                    <span className="text-sm text-muted-foreground">Checking your training load</span>
                  </div>
                )}
                {offer}
              </div>
            )}
            {problem && !found?.changes.length && (
              <p role="alert" className="mt-4 text-destructive">
                {problem}
              </p>
            )}
          </div>

          {!aimless && <Goals goals={goals} />}
          <PlanLoad load={load} />
        </div>
      </Scroller>
      <Request input={input} setInput={setInput} busy={thinking || saving} onSend={() => input.trim() && void ask(input.trim())} />
    </div>
  );
}

/** Adding sessions to Garmin, which goes on by itself on the server when this screen is left. */
function useGarmin() {
  const router = useRouter();
  const [adding, setAdding] = useState<string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  async function add(days: string[]) {
    if (!days.length) return;
    setAdding(days);
    setProblem(null);
    const result = await fetch("/api/body/garmin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ days }) })
      .then((r): Promise<Result<Added>> => r.json())
      .catch((err) => ({ ok: false as const, error: explainFailure("Adding it to Garmin", err) }));
    const wrong = result.ok ? result.data.problem : result.error;
    if (result.ok && result.data.added && !wrong) {
      buzz();
      toast.success(result.data.added === 1 ? "Added to Garmin" : `${result.data.added} sessions added to Garmin`);
    }
    setProblem(wrong);
    // Together, so a button doesn't come back for the moment in between.
    startTransition(() => {
      router.refresh();
      setAdding([]);
    });
  }
  return { adding, problem, add };
}

const daysLeft = (n: number) => (n === 0 ? "Today" : n === 1 ? "1 day" : `${n} days`);

function Goals({ goals: { race, ippt, saved } }: { goals: PlanPage["goals"] }) {
  return (
    <section className="flex flex-col gap-2.5 rounded-lg border border-border bg-card p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="editorial-display text-xl">Goals</h2>
        <Link href="/body/plan/goals" className="tap-area text-sm text-muted-foreground hover:text-foreground">
          {race || ippt || saved ? "Edit" : "Add"}
        </Link>
      </div>
      {race && (
        <p className="flex justify-between gap-3">
          <span>
            {race.label} in {formatRaceTime(race.target_s)}
          </span>
          {race.days_left !== null && race.days_left >= 0 && <span className="shrink-0 tabular-nums text-muted-foreground">{daysLeft(race.days_left)}</span>}
        </p>
      )}
      {ippt && (
        <p className="flex justify-between gap-3">
          <span>{ippt.name}</span>
          <span className="shrink-0 tabular-nums text-muted-foreground">{[ippt.now === null ? "Add your results" : `${ippt.now} of ${ippt.target} points`, ippt.days_left !== null && ippt.days_left >= 0 && daysLeft(ippt.days_left)].filter(Boolean).join(" · ")}</span>
        </p>
      )}
      {!race && !ippt && <p className="text-muted-foreground">{saved ? "No race or IPPT date" : "A race, an IPPT award, or anything else you train for"}</p>}
    </section>
  );
}

/** Looks and works like Ask's. */
function Request({ input, setInput, busy, onSend }: { input: string; setInput: (text: string) => void; busy: boolean; onSend: () => void }) {
  const { canListen, listening, toggleVoice } = useDictation(input, setInput);
  return (
    <div data-composer className="border-t border-border bg-accent/20 px-4 py-3">
      <form
        className="relative mx-auto max-w-xl rounded-2xl border border-border bg-background transition-colors focus-within:border-brand/60"
        onSubmit={(e) => {
          e.preventDefault();
          onSend();
        }}
      >
        <Textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (isEnter(e) && !e.shiftKey) {
              e.preventDefault();
              onSend();
            }
          }}
          aria-label="Change the plan"
          placeholder="Change the plan…"
          maxLength={2000}
          rows={1}
          disabled={busy}
          className="max-h-40 min-h-12 resize-none border-0 bg-transparent py-3 pl-3.5 pr-24 text-body shadow-none [field-sizing:content] focus-visible:ring-0"
        />
        <div className="absolute bottom-2 right-2 flex items-center gap-1">
          {canListen && (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className={cn("h-8 w-8", listening ? "text-brand" : "text-muted-foreground")}
              disabled={busy}
              aria-label={listening ? "Stop listening" : "Speak your request"}
              aria-pressed={listening}
              onClick={toggleVoice}
            >
              <Mic className={cn(listening && "motion-safe:animate-pulse")} />
            </Button>
          )}
          <Button type="submit" size="icon" variant="brand" className="h-8 w-8" disabled={busy || !input.trim()} aria-label="Send">
            <ArrowUp />
          </Button>
        </div>
      </form>
    </div>
  );
}
