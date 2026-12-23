"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw, X } from "lucide-react";
import { KeyCaps } from "@/components/shell/key-caps";
import { Button } from "@/components/ui/button";
import { usePreferences } from "@/lib/preferences/react";
import { setPreferences } from "@/lib/preferences/store";
import { PAIR_MS } from "@/lib/shortcuts/dispatch";
import { comboOf, conflictOf, FIXED, keysFor, refusal, SHORTCUTS, type OwnKeys, type Shortcut, type ShortcutId } from "@/lib/shortcuts/registry";
import { cn } from "@/lib/utils";
import { Setting } from "./row";

const GROUPS = [...new Set(SHORTCUTS.map((s) => s.group))];

/** Every shortcut, with its keys as a button that records new ones. */
export function KeysSetting() {
  const { keys: own } = usePreferences("shortcuts");
  const [recording, setRecording] = useState<ShortcutId | null>(null);
  const [problem, setProblem] = useState<{ id: ShortcutId; text: string } | null>(null);

  function choose(id: ShortcutId, keys: string | undefined) {
    const next: OwnKeys = { ...own };
    if (keys === undefined) delete next[id];
    else next[id] = keys;
    setPreferences("shortcuts", { keys: next });
    setProblem(null);
  }

  function finish(id: ShortcutId, keys: string | null) {
    setRecording(null);
    if (!keys) return;
    const standard: readonly string[] = SHORTCUTS.find((s) => s.id === id)!.keys;
    if (standard.length === 1 && standard[0] === keys) return choose(id, undefined);
    const why = refusal(keys);
    const taken = conflictOf(id, keys, own);
    if (why || taken) return setProblem({ id, text: why ?? `“${taken!.label}” already uses that. Change or remove it first.` });
    choose(id, keys);
  }

  return (
    <Setting id="keys" wide>
      <div className="flex flex-col gap-6">
        {GROUPS.map((group) => (
          <section key={group} aria-label={group}>
            <h4 className="mb-1 text-xs text-muted-foreground">{group}</h4>
            <ul className="divide-y divide-border">
              {(SHORTCUTS as readonly (Shortcut & { id: ShortcutId })[])
                .filter((s) => s.group === group)
                .map((s) => (
                  <li key={s.id} className="group py-1.5">
                    <div className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 text-sm">{s.label}</span>
                      {own[s.id] !== undefined && (
                        <Button size="icon" variant="ghost" className="tap-area h-7 w-7" aria-label={`Put back the usual keys for ${s.label}`} title="Put back the usual keys" onClick={() => choose(s.id, undefined)}>
                          <RotateCcw className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {keysFor(s, own).length > 0 && (
                        <Button size="icon" variant="ghost" className="tap-area h-7 w-7 opacity-0 transition-opacity focus-visible:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100 [@media(pointer:coarse)]:opacity-100" aria-label={`Remove the keys for ${s.label}`} title="Remove" onClick={() => choose(s.id, "")}>
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      <Recorder
                        label={s.label}
                        keys={keysFor(s, own)}
                        isRecording={recording === s.id}
                        onStart={() => {
                          setProblem(null);
                          setRecording(s.id);
                        }}
                        onDone={(keys) => finish(s.id, keys)}
                      />
                    </div>
                    {problem?.id === s.id && (
                      <p role="alert" className="mt-1 text-xs text-destructive">
                        {problem.text}
                      </p>
                    )}
                  </li>
                ))}
            </ul>
          </section>
        ))}
        <p className="text-xs text-muted-foreground">
          These always stay the same: {FIXED.flatMap((f) => f.items.map((i) => `${i.keys} (${i.label.toLowerCase()})`)).join(", ")}.
        </p>
      </div>
    </Setting>
  );
}

/** Shows the keys; once pressed, takes the next one, or two pressed in a row. */
function Recorder({
  label,
  keys,
  isRecording,
  onStart,
  onDone,
}: {
  label: string;
  keys: readonly string[];
  isRecording: boolean;
  onStart: () => void;
  onDone: (keys: string | null) => void;
}) {
  const [first, setFirst] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function done(result: string | null) {
    clearTimeout(timer.current);
    setFirst(null);
    onDone(result);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!isRecording) return;
    // Tab still leaves, so nobody gets stuck here.
    if (e.key === "Tab") return done(first);
    e.preventDefault();
    e.stopPropagation();
    if (e.key === "Escape") return done(null);
    const combo = comboOf(e);
    if (!combo) return;
    if (first) return done(`${first} ${combo}`);
    // A key that can't start a pair, or isn't allowed at all, is final.
    if (combo.startsWith("mod+") || refusal(combo)) return done(combo);
    setFirst(combo);
    timer.current = setTimeout(() => done(combo), PAIR_MS);
  }

  return (
    <button
      type="button"
      aria-label={isRecording ? `Press keys for ${label}` : `Change the keys for ${label}`}
      onClick={() => (isRecording ? done(null) : onStart())}
      onKeyDown={onKeyDown}
      onBlur={() => isRecording && done(first)}
      className={cn(
        "flex min-h-8 min-w-24 items-center justify-center gap-1.5 rounded-md border px-2 text-xs text-muted-foreground transition-colors [@media(pointer:coarse)]:min-h-10",
        isRecording ? "border-brand ring-1 ring-brand" : "border-border hover:bg-accent",
      )}
    >
      {isRecording ? (
        first ? (
          <>
            <KeyCaps keys={first} /> then…
          </>
        ) : (
          "Press keys"
        )
      ) : keys.length ? (
        keys.map((k) => <KeyCaps key={k} keys={k} />)
      ) : (
        "None"
      )}
    </button>
  );
}
