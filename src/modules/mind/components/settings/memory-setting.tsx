"use client";

import { useState, useTransition } from "react";
import { Setting } from "@/components/settings/row";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { explainFailure } from "@/lib/problems/browser";
import { toast } from "@/lib/toast";
import { saidIn } from "@/lib/ui/said";
import { correctMemoryAction, forgetAction, rememberAction } from "@/modules/mind/actions/memory";

type Fact = { id: string; fact: string };
type Said<T> = { ok: true; data: T } | { ok: false; error: string };
const attempt = <T,>(work: Promise<Said<T>>): Promise<Said<T>> => work.catch((err) => ({ ok: false, error: explainFailure("Settings: what Ask remembers", err) }));

/** The facts Ask carries into every conversation: each can be corrected or forgotten here. */
export function MemorySetting({ facts: saved }: { facts: Fact[] }) {
  const [facts, setFacts] = useState(saved);
  // The list as the server has it now, after a fact was kept somewhere else.
  const [seen, setSeen] = useState(saved);
  if (seen !== saved) {
    setSeen(saved);
    setFacts(saved);
  }
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();

  function add(e: React.FormEvent) {
    e.preventDefault();
    setProblem(null);
    startTransition(async () => {
      const said = await attempt(rememberAction(text));
      if (!said.ok) return setProblem(said.error);
      setFacts((was) => (was.some((f) => f.id === said.data.id) ? was : [said.data, ...was]));
      setText("");
    });
  }

  function forget(fact: Fact) {
    startTransition(async () => {
      const said = await attempt(forgetAction(fact.id));
      if (!said.ok) return void toast.error(said.error);
      setFacts((was) => was.filter((f) => f.id !== fact.id));
      toast("Forgotten", {
        duration: 8_000,
        action: {
          label: "Undo",
          onClick: () =>
            void attempt(rememberAction(fact.fact)).then((back) => {
              if (back.ok) setFacts((was) => (was.some((f) => f.id === back.data.id) ? was : [back.data, ...was]));
              else toast.error(back.error);
            }),
        },
      });
    });
  }

  return (
    <Setting id="memory" wide>
      <form onSubmit={add} noValidate>
        <Label htmlFor="new-fact">Something it should know</Label>
        <div className="mt-1.5 flex gap-2">
          <Input
            id="new-fact"
            placeholder="I prefer to train in the morning"
            autoComplete="off"
            value={text}
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? "fact-problem" : undefined}
            onChange={(e) => {
              setText(e.target.value);
              setProblem(null);
            }}
          />
          <Button type="submit" className="shrink-0" disabled={busy || !text.trim()}>
            Add
          </Button>
        </div>
        {problem && (
          <p id="fact-problem" role="alert" className="mt-1.5 text-sm text-destructive">
            {problem}
          </p>
        )}
      </form>
      {facts.length ? (
        <ul aria-label="What Ask remembers" className="divide-y divide-border">
          {facts.map((f) => (
            <li key={f.id} className="py-2">
              {editing === f.id ? (
                <Correct
                  fact={f}
                  onDone={(fact) => {
                    if (fact) setFacts((was) => was.map((w) => (w.id === f.id ? { ...w, fact } : w)));
                    setEditing(null);
                  }}
                />
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <span className="min-w-0 flex-1 basis-56 text-sm [overflow-wrap:anywhere]">{f.fact}</span>
                  <span className="-mx-3 flex gap-1">
                    <Button size="sm" variant="ghost" disabled={busy} aria-label={`Change: ${f.fact}`} onClick={() => setEditing(f.id)}>
                      Change
                    </Button>
                    <Button size="sm" variant="ghost" disabled={busy} aria-label={`Forget: ${f.fact}`} onClick={() => forget(f)}>
                      Forget
                    </Button>
                  </span>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Nothing yet. Tell Ask &ldquo;remember that…&rdquo;, or add it here.</p>
      )}
    </Setting>
  );
}

function Correct({ fact, onDone }: { fact: Fact; onDone: (fact?: string) => void }) {
  const [text, setText] = useState(fact.fact);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  function save(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const said = await attempt(correctMemoryAction(fact.id, text));
      if (said.ok) onDone(said.data);
      else setProblem(said.error);
    });
  }
  return (
    <form onSubmit={save} noValidate>
      <Input autoFocus aria-label="What it should remember" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Escape" && onDone()} />
      {problem && (
        <p role="alert" className="mt-1.5 text-sm text-destructive">
          {problem}
        </p>
      )}
      <div className="mt-2 flex gap-2">
        <Button type="submit" size="sm" disabled={busy || !text.trim()}>
          Save
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => onDone()}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

type Finished = { ok: boolean; articlesEmbedded?: number; chunksEmbedded?: number; notesEmbedded?: number; failed?: number; error?: string };

/** Reads in whatever Ask can't search yet. It does this by itself; this is for when something can't be found. */
export function RereadSetting() {
  const [busy, setBusy] = useState(false);
  async function reread() {
    setBusy(true);
    const id = toast.loading("Reading your library…");
    try {
      const res = await fetch("/api/embeddings/backfill", { method: "POST", cache: "no-store" });
      if (!res.ok) return void toast.error(await saidIn(res), { id });
      const last = (await res.text()).split("\n").find((l) => l.startsWith("DONE "));
      const said = last ? (JSON.parse(last.slice(5)) as Finished) : null;
      if (!said?.ok) return void toast.error(said?.error ?? "Couldn't read your library", { id });
      const read = (said.articlesEmbedded ?? 0) + (said.chunksEmbedded ?? 0) + (said.notesEmbedded ?? 0);
      toast.success(read ? `Read ${read} new ${read === 1 ? "part" : "parts"} of your library` : "Ask has read everything already", { id });
    } catch (err) {
      toast.failure(err, "Couldn't read your library", { id });
    } finally {
      setBusy(false);
    }
  }
  return (
    <Setting id="reread">
      <Button variant="outline" size="sm" disabled={busy} onClick={() => void reread()}>
        {busy && <Spinner className="h-3.5 w-3.5" />}
        Read it again
      </Button>
    </Setting>
  );
}
