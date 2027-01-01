"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronRight, Mic, Watch } from "lucide-react";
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
import { bringToTop } from "@/lib/ui/scroll";
import { sayWithUndo } from "@/lib/ui/undo";
import { cn } from "@/lib/utils";
import type { Added } from "@/modules/body/lib/plan/garmin";
import { openOn } from "@/modules/body/lib/plan/rules";
import type { Change } from "@/modules/body/lib/plan/schema";
import { whenIs, WHOLE } from "@/modules/body/lib/plan/words";
import { askForPlan, keepPlan, putPlan, type Chat } from "@/modules/body/plan-actions";
import type { PlanPage } from "@/modules/body/queries";
import { PlanLoad } from "./plan-load";
import { PlanOffer } from "./plan-offer";
import { PlanSession } from "./plan-session";
import { Asked, Spoken } from "./plan-talk";
import { PlanWeek } from "./plan-week";

const STARTS = ["Push and legs tomorrow, in 1h 15m", "At home tomorrow, 30 minutes", "I slept badly, make it easier"];
/** Requests about the whole plan, and not one day they name. */
const wholeOf = (text: string) => (Object.keys(WHOLE) as (keyof typeof WHOLE)[]).find((k) => WHOLE[k] === text);

/** The two weeks from Garmin and the app together, and the week's conversation about them. */
export function PlanScreen({ data, late, goalsSaved = false }: { data: PlanPage; late: number | null; goalsSaved?: boolean }) {
  const router = useRouter();
  const { today, days, load, hasWatch, goals } = data;
  const [open, setOpen] = useState(() => openOn(days, today));
  const [asked, setAsked] = useState<string | null>(null);
  const [chat, setChat] = useState<Chat>(data.chat);
  // As the server has it now, after something changed.
  const [last, setLast] = useState(data.chat);
  if (last !== data.chat) {
    setLast(data.chat);
    setChat(data.chat);
  }
  const found = chat.suggestion;
  const [thinking, setThinking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const garmin = useGarmin();
  const [fitted, setFitted] = useState(false);
  const talk = useRef<HTMLElement>(null);
  const spoke = useRef(false);
  // On every drawing: which day is open decides what is there to welcome.
  useArrivals({});

  const day = days.find((d) => d.day === open) ?? days[0];
  const now = useMemo(() => new Map(days.flatMap((d) => d.items.flatMap((i) => (i.own ? [[d.day, i.session] as const] : [])))), [days]);
  const week = days.findIndex((d) => d.day === day.day) >= 7 ? days.slice(7) : days.slice(0, 7);
  const left = hasWatch ? week.filter((d) => d.day >= today && d.items.some((i) => i.own && !i.status && i.session.watch !== "sent")).map((d) => d.day) : [];
  const empty = ![...now.keys()].some((d) => d >= today);

  // What they said goes to the top, with the answer under it.
  useEffect(() => {
    if (spoke.current) bringToTop([...(talk.current?.querySelectorAll("[data-asked]") ?? [])].at(-1));
  }, [thinking, chat.messages.length]);

  async function ask(text: string) {
    if (thinking || saving) return;
    const whole = wholeOf(text);
    spoke.current = true;
    setAsked(text);
    setInput("");
    setProblem(null);
    setThinking(true);
    const result = await askForPlan(whole ? { whole } : { text }).catch((err) => ({
      ok: false as const,
      error: explainFailure("Changing the plan", err),
    }));
    setThinking(false);
    setAsked(null);
    if (result.ok) {
      setChat(result.data);
      if (whole) setFitted(true);
      // Coming back to this screen has to find it too.
      return startTransition(() => router.refresh());
    }
    // What was asked is there to try again.
    setProblem(result.error);
    setInput((typed) => typed || (whole ? "" : text));
  }

  async function put(changes: Change[], how: "used" | "undone") {
    const result = await putPlan(changes, how).catch((err) => ({ ok: false as const, error: explainFailure("Saving the plan", err) }));
    return result.ok ? { ok: true as const, data: result.data } : result;
  }

  async function use() {
    if (!found) return;
    setSaving(true);
    setProblem(null);
    const { changes } = found;
    const result = await put(changes, "used");
    setSaving(false);
    if (!result.ok) return setProblem(result.error);
    buzz();
    answered("used");
    const sessions = hasWatch ? changes.flatMap((c) => (c.session ? [c.day] : [])) : [];
    void garmin.add(sessions);
    const first = changes.find((c) => c.session) ?? changes[0];
    setOpen(first.day);
    talk.current?.closest("[data-scroller]")?.scrollTo({ top: 0, behavior: isStill() ? "auto" : "smooth" });
    arrive(`plan-${first.day}`);
    sayWithUndo("Plan changed", async () => {
      const back = await put(result.data.before, "undone");
      if (back.ok) void garmin.add(back.data.old);
      return back.ok ? { ok: true, data: [`plan-${first.day}`] } : back;
    });
  }

  const answered = (outcome: "used" | "kept") =>
    setChat(({ messages, suggestion }) => ({ messages: messages.map((m) => (m.id === suggestion?.id ? { ...m, outcome } : m)), suggestion: null }));

  async function keep() {
    answered("kept");
    setProblem(null);
    const result = await keepPlan().catch((err) => ({ ok: false as const, error: explainFailure("Keeping your plan", err) }));
    if (!result.ok) setProblem(result.error);
  }

  const quiet = !chat.messages.length && !thinking;
  // Once they talk, only what the plan as a whole still needs is offered.
  const whole = empty ? [WHOLE.week] : goalsSaved && !fitted ? [WHOLE.goals] : [];
  const starts = thinking || found ? [] : quiet ? [...whole, ...STARTS.slice(0, whole.length ? 2 : 3)] : whole;
  // Without a goal there's nothing to plan for yet, so that comes first.
  const aimless = empty && !goals.saved && !goals.race && !goals.ippt;
  function toSuggestion() {
    const card = document.getElementById("suggestion");
    bringToTop(card);
    card?.focus({ preventScroll: true });
  }
  return (
    <div className="flex h-full flex-col">
      {late !== null && <WhenBodyWakes asked={late} />}
      <Scroller className="h-auto min-h-0 flex-1">
        <div className="mx-auto flex max-w-xl flex-col gap-7 px-4 pb-10 pt-6">
          <h1 className="sr-only">Training plan</h1>
          <div className="flex flex-col gap-3">
            <PlanWeek days={days} open={day.day} today={today} onOpen={setOpen} />
            {found && (
              <Button variant="outline" className="h-11 w-full" onClick={toSuggestion}>
                <ArrowDown /> See the suggested change
              </Button>
            )}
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
          {day.items.length ? (
            day.items.map((item, i) => <PlanSession key={`${day.day}-${i}`} item={item} today={today} load={load} hasWatch={hasWatch} adding={garmin.adding.includes(day.day)} onAsk={ask} onAdd={() => void garmin.add([day.day])} />)
          ) : (
            <div className="flex flex-col gap-1">
              <h3 className="editorial-display text-2xl">Nothing planned</h3>
              <p className="text-muted-foreground">{whenIs(day.day, today)}</p>
            </div>
          )}

          {aimless && <NoGoals />}
          {/* What the plan goes by, small: this screen is for the days and the chat. */}
          <div className="divide-y divide-border border-y border-border text-sm">
            {!aimless && <GoalsRow goals={goals} />}
            <PlanLoad load={load} />
          </div>
          <section ref={talk} aria-label="Chat" className="flex flex-col gap-5 empty:hidden">
            {(!quiet || data.chat.earlier) && (
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="editorial-display text-xl">{data.chat.next ? "Next week’s chat" : "This week’s chat"}</h2>
                {data.chat.earlier && (
                  <Link href="/body/plan/chats" className="tap-area text-sm text-muted-foreground hover:text-foreground">
                    Earlier weeks
                  </Link>
                )}
              </div>
            )}
            {!quiet && (
              <div role="log" className="flex flex-col gap-5">
                {chat.messages.map((m) => m.id !== found?.id && <Spoken key={m.id} message={m} today={today} />)}
                {/* Last, whatever was said since: it's what waits for an answer. */}
                {found && <PlanOffer found={found} now={now} today={today} busy={saving || thinking} garmin={hasWatch && found.changes.some((c) => c.session)} problem={thinking ? null : problem} onUse={() => void use()} onKeep={() => void keep()} />}
                {asked && <Asked>{asked}</Asked>}
                {thinking && (
                  <div role="status" className="flex flex-col items-center gap-2">
                    <SymbolArt art={{ kind: "thinking", tabs: ["body"] }} className="h-44 max-w-72" />
                    <span className="text-sm text-muted-foreground">Checking your training load</span>
                  </div>
                )}
              </div>
            )}
            {problem && !found && (
              <p role="alert" className="text-destructive">
                {problem}
              </p>
            )}
            {starts.length > 0 && (
              <ul className="flex flex-col gap-2">
                {starts.map((text) => (
                  <li key={text}>
                    <button type="button" onClick={() => void ask(text)} className="min-h-12 w-full rounded-xl border border-border px-4 py-2 text-left transition-colors hover:bg-accent">
                      {text}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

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

function NoGoals() {
  return (
    <section className="flex flex-col gap-2.5 rounded-lg border border-border bg-card p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="editorial-display text-xl">Goals</h2>
        <Link href="/body/plan/goals" className="tap-area text-sm text-muted-foreground hover:text-foreground">
          Add
        </Link>
      </div>
      <p className="text-muted-foreground">A race, an IPPT award, or anything else you train for</p>
    </section>
  );
}

function GoalsRow({ goals: { race, ippt } }: { goals: PlanPage["goals"] }) {
  const known = [
    race && [race.label, race.days_left !== null && race.days_left >= 0 && daysLeft(race.days_left)].filter(Boolean).join(" "),
    ippt && (ippt.now === null ? "IPPT" : `IPPT ${ippt.now}/${ippt.target}`),
  ].filter(Boolean);
  return (
    <Link href="/body/plan/goals" className="flex min-h-11 items-center justify-between gap-3 py-2 text-muted-foreground transition-colors hover:text-foreground">
      <h2 className="shrink-0">Goals</h2>
      <span className="flex min-w-0 items-center gap-2">
        <span className="text-right tabular-nums">{known.join(" · ")}</span>
        <ChevronRight aria-hidden className="h-4 w-4 shrink-0" />
      </span>
    </Link>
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
