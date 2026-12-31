"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { ArrowUp, Check, ChevronDown, Cpu, Mic, Paperclip, Square, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { CHAT_MODELS, getChatModel } from "@/lib/ai/models";
import { toast } from "@/lib/toast";
import { isEnter } from "@/lib/ui/keys";
import { cn } from "@/lib/utils";
import { searchAttachableItemsAction, type AttachableItem } from "@/modules/mind/actions/ask";
import { KindIcon } from "./sources";

// ── Voice input — Web Speech API, browser-only, feature-detected ────────
type SpeechResultLike = { 0: { transcript: string }; isFinal: boolean };
type SpeechEventLike = { results: ArrayLike<SpeechResultLike> };
type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: SpeechEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
function getSpeechRecognition(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const never = () => () => {};

/** Where a question is typed or spoken, with anything it should read beside it. Ask picks its tools by itself. */
export function Composer({
  input,
  setInput,
  inputRef,
  streaming,
  onSubmit,
  onStop,
  modelId,
  onModel,
  canChooseModel,
  contextItems,
  setContextItems,
}: {
  input: string;
  setInput: (text: string) => void;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  streaming: boolean;
  onSubmit: () => void;
  onStop: () => void;
  modelId: string;
  onModel: (id: string) => void;
  /** Only the owner may. */
  canChooseModel: boolean;
  contextItems: AttachableItem[];
  setContextItems: (change: (was: AttachableItem[]) => AttachableItem[]) => void;
}) {
  const [listening, setListening] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const voiceBaseRef = useRef("");
  // The server can't know, and says no.
  const canListen = useSyncExternalStore(never, () => getSpeechRecognition() !== null, () => false);
  useEffect(() => () => recognitionRef.current?.stop(), []);

  const toggleVoice = useCallback(() => {
    if (listening) {
      recognitionRef.current?.stop();
      return;
    }
    const Ctor = getSpeechRecognition();
    if (!Ctor) {
      toast.warning("Voice input isn't supported in this browser");
      return;
    }
    const rec = new Ctor();
    recognitionRef.current = rec;
    rec.lang = "en-US";
    rec.interimResults = true;
    rec.continuous = false;
    voiceBaseRef.current = input ? input.trimEnd() + " " : "";
    rec.onresult = (e) => {
      let transcript = "";
      for (let i = 0; i < e.results.length; i++) transcript += e.results[i][0].transcript;
      setInput(voiceBaseRef.current + transcript);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
    setListening(true);
  }, [listening, input, setInput]);

  return (
        <div
          className="border-t border-border bg-accent/20 px-4 pt-3 sm:px-6"
          style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}
        >
          <div className="mx-auto max-w-3xl">
            {attachOpen && (
              <AttachContextPanel
                attachedIds={contextItems.map((c) => c.id)}
                onAdd={(item) =>
                  setContextItems((prev) => (prev.some((p) => p.id === item.id) ? prev : [...prev, item]))
                }
                onClose={() => setAttachOpen(false)}
              />
            )}
            {contextItems.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {contextItems.map((c) => (
                  <span
                    key={c.id}
                    className="inline-flex items-center gap-1.5 rounded-full bg-accent px-2.5 py-1 text-xs"
                    title={c.title}
                  >
                    <KindIcon kind={c.kind} />
                    <span className="max-w-[180px] truncate">{c.title}</span>
                    <button
                      onClick={() => setContextItems((prev) => prev.filter((p) => p.id !== c.id))}
                      className="rounded-full p-0.5 text-muted-foreground hover:bg-background hover:text-foreground"
                      aria-label={`Leave out ${c.title}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <form
              data-tour="composer"
              onSubmit={(e) => {
                e.preventDefault();
                onSubmit();
              }}
              className="relative rounded-2xl border border-border bg-background focus-within:ring-1 focus-within:ring-ring"
            >
              <Textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (isEnter(e) && !e.shiftKey) {
                    e.preventDefault();
                    onSubmit();
                  }
                }}
                aria-label="Your question"
                data-tour="question"
                placeholder="Ask, or say what to add…"
                className="min-h-[56px] resize-none border-0 bg-transparent px-3.5 pt-3 pb-12 text-body shadow-none focus-visible:ring-0"
                disabled={streaming}
              />
              <div className="absolute inset-x-2 bottom-2 flex items-center gap-1">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 text-muted-foreground"
                  disabled={streaming}
                  aria-label="Add something from your library"
                  aria-expanded={attachOpen}
                  title="Add something from your library"
                  onClick={() => setAttachOpen((v) => !v)}
                >
                  <Paperclip />
                </Button>
                {canListen && (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className={cn("h-8 w-8", listening ? "text-brand" : "text-muted-foreground")}
                    disabled={streaming}
                    aria-label={listening ? "Stop listening" : "Speak your question"}
                    aria-pressed={listening}
                    title={listening ? "Stop listening" : "Speak your question"}
                    onClick={toggleVoice}
                  >
                    <Mic className={cn(listening && "motion-safe:animate-pulse")} />
                  </Button>
                )}
                {canChooseModel && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button size="sm" variant="ghost" className="h-7 gap-1 px-2 text-xs text-muted-foreground" disabled={streaming} aria-label={`Model: ${getChatModel(modelId).label}`}>
                        <Cpu className="h-3.5 w-3.5" />
                        <span className="hidden max-w-[120px] truncate sm:inline">{getChatModel(modelId).label}</span>
                        <ChevronDown className="h-3 w-3 opacity-60" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" side="top" className="w-56">
                      <DropdownMenuLabel>Model</DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      {CHAT_MODELS.map((m) => (
                        <DropdownMenuItem key={m.id} onClick={() => onModel(m.id)} className="flex items-center justify-between gap-2">
                          <span className="flex flex-col">
                            <span>{m.label}</span>
                            {m.hint && <span className="text-2xs text-muted-foreground">{m.hint}</span>}
                          </span>
                          {modelId === m.id && <Check className="h-3.5 w-3.5" />}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}

                <div className="ml-auto">
                  {streaming ? (
                    <Button type="button" size="icon" variant="brand" className="h-8 w-8" onClick={onStop} aria-label="Stop" title="Stop">
                      <Square className="fill-current" />
                    </Button>
                  ) : (
                    <Button type="submit" size="icon" variant="brand" className="h-8 w-8" disabled={!input.trim()} data-tour="send" aria-label="Send" title="Send (Enter)">
                      <ArrowUp />
                    </Button>
                  )}
                </div>
              </div>
            </form>
            <p className="mt-1.5 hidden text-center text-xs text-muted-foreground [@media(hover:hover)]:block">Enter to send, Shift+Enter for a new line</p>
          </div>
        </div>
  );
}

/** Picker panel: search recent directory items and attach them as context. */
function AttachContextPanel({
  attachedIds,
  onAdd,
  onClose,
}: {
  attachedIds: string[];
  onAdd: (item: AttachableItem) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<AttachableItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const handle = setTimeout(() => {
      searchAttachableItemsAction(query)
        .then((r) => {
          if (!cancelled) setItems(r);
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [query]);

  return (
    <div className="mb-2 rounded-lg border border-border bg-card p-2 shadow-sm">
      <div className="mb-2 flex items-center gap-2">
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search items to attach…"
          className="h-7 flex-1 rounded-md border border-border bg-background px-2 text-xs outline-none"
        />
        <button onClick={onClose} className="rounded p-1 text-muted-foreground hover:bg-accent" aria-label="Close">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="max-h-44 overflow-y-auto">
        {loading ? (
          <div className="flex items-center gap-2 px-2 py-3 text-xs text-muted-foreground">
            <Spinner className="h-3.5 w-3.5" /> Searching…
          </div>
        ) : items.length === 0 ? (
          <div className="px-2 py-3 text-xs text-muted-foreground">No items found.</div>
        ) : (
          items.map((it) => {
            const added = attachedIds.includes(it.id);
            return (
              <button
                key={it.id}
                onClick={() => onAdd(it)}
                disabled={added}
                className={cn(
                  "flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-note transition-colors",
                  added ? "text-muted-foreground" : "hover:bg-accent",
                )}
              >
                <KindIcon kind={it.kind} />
                <span className="min-w-0 flex-1 truncate">{it.title}</span>
                {added && <Check className="h-3.5 w-3.5 shrink-0" style={{ color: "hsl(var(--brand))" }} />}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
