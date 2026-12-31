"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Brain, Menu, Plus, X } from "lucide-react";
import { SymbolArt, useSymbolArt } from "@/components/symbols/symbol-art";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useDraft } from "@/components/use-draft";
import { CHAT_MODELS, DEFAULT_CHAT_MODEL } from "@/lib/ai/models";
import { explainFailure } from "@/lib/problems/browser";
import { read } from "@/lib/read";
import { ASK_MODEL_KEY, getScopedItem, setScopedItem } from "@/lib/settings";
import { toast } from "@/lib/toast";
import { hasKept, keep, keptValue, useKept } from "@/lib/ui/kept";
import { replaceUrl } from "@/lib/ui/replace-url";
import { saidIn } from "@/lib/ui/said";
import { isSeveredResponse } from "@/lib/ui/severed";
import { cn } from "@/lib/utils";
import type { AttachableItem } from "@/modules/mind/actions/ask";
import { createThread, deleteThread, loadThread, renameThread, settleOffer, type ThreadMessage, type ThreadSummary } from "@/modules/mind/actions/ask-threads";
import { fetchDirectoryItemByIdAction } from "@/modules/mind/actions/directory";
import type { KeptOffer } from "@/modules/mind/lib/ai/ask/offers";
import { changeSetting } from "./change-setting";
import { MessageBubble } from "./answer";
import { Composer } from "./composer";
import { historyOf, hydrate, readAnswer, type Message } from "./message";
import { seek } from "./passage";
import { afterSaving, saveMessage } from "./save-message";
import { ThreadList } from "./thread-list";

/** The answer being written, which goes on while another tab is open. */
const asking: { current: AbortController | null } = { current: null };

export function AskShell({
  owner,
  initialThreads,
  activeThreadId,
  initialMessages,
  initialPrefill,
  initialAttachId,
  suggestions,
  accountModel,
  canChooseModel,
  fresh,
}: {
  /** Whose conversations these are. */
  owner: string;
  initialThreads: ThreadSummary[];
  activeThreadId: string | null;
  initialMessages: ThreadMessage[];
  /** Cross-surface hand-off: /ask?prefill=…&attach=<directoryItemId>. */
  initialPrefill?: string;
  initialAttachId?: string;
  suggestions: string[];
  /** The model chosen in Settings, for a device where none was picked in Ask. */
  accountModel: string | null;
  /** Only the owner may. Everyone else gets the default. */
  canChooseModel: boolean;
  /** There is nothing of theirs to ask about yet. */
  fresh: boolean;
}) {
  const router = useRouter();
  // The conversation outlives this screen: going to another tab and back finds
  // it as it was, with an answer that was still being written carried on.
  const [begun] = useState(() => {
    const first = { threads: initialThreads, threadId: activeThreadId, messages: initialMessages.map(hydrate) };
    const asked = Boolean(activeThreadId || initialPrefill || initialAttachId);
    const same = keptValue(owner, "threadId") === activeThreadId;
    if (typeof window !== "undefined" && (!hasKept(owner, "messages") || (asked && !(activeThreadId && same)))) {
      asking.current?.abort();
      keep(owner, { ...first, streaming: false, error: null });
    }
    return first;
  });
  const [threads, setThreads] = useKept<ThreadSummary[]>(owner, "threads", begun.threads);
  const [threadId, setThreadId] = useKept<string | null>(owner, "threadId", begun.threadId);
  const [messages, setMessages] = useKept<Message[]>(owner, "messages", begun.messages);
  const [switching, setSwitching] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useKept(owner, "streaming", false);
  const symbols = useSymbolArt();
  const [error, setError] = useKept<string | null>(owner, "error", null);
  const [modelId, setModelId] = useState<string>(accountModel ?? DEFAULT_CHAT_MODEL);
  const [contextItems, setContextItems] = useState<AttachableItem[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  /** At the end of the conversation, so the view follows what's written. Set by scrolling: a chart can add more than a screen at once. */
  const following = useRef(true);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // The tab's own link leads to an empty Ask. This is the conversation that was found there.
  useEffect(() => {
    const found = keptValue(owner, "threadId") as string | null;
    if (found && !location.search) replaceUrl(`/ask?thread=${found}`);
    const el = scrollRef.current;
    // The first screen starts at its top. Only a conversation opens at its end.
    if (el && !el.querySelector("[data-ask-start]")) el.scrollTop = el.scrollHeight;
  }, [owner]);

  // Refresh the sidebar list from the server (after create/rename/delete).
  const refreshThreads = useCallback(() => {
    void read<ThreadSummary[]>("/api/ask/threads").then(setThreads).catch(() => {});
  }, [setThreads]);

  // ── Thread navigation (client-side for instant switching; URL kept in sync
  // via history.replaceState so a conversation is resumable/shareable). ──
  const selectThread = useCallback(
    async (id: string) => {
      if (id === threadId || streaming) {
        setDrawerOpen(false);
        return;
      }
      setDrawerOpen(false);
      setSwitching(true);
      setError(null);
      try {
        const t = await loadThread(id);
        if (t) {
          setThreadId(id);
          setMessages(t.messages.map(hydrate));
          replaceUrl(`/ask?thread=${id}`);
        }
      } finally {
        setSwitching(false);
      }
    },
    [threadId, streaming, setError, setMessages, setThreadId],
  );

  const newChat = useCallback(() => {
    if (streaming) return;
    setDrawerOpen(false);
    setThreadId(null);
    setMessages([]);
    setError(null);
    replaceUrl("/ask");
    inputRef.current?.focus();
  }, [streaming, setError, setMessages, setThreadId]);

  const removeThread = useCallback(
    async (id: string) => {
      setThreads((prev) => prev.filter((t) => t.id !== id));
      const r = await deleteThread(id).catch((err) => ({ ok: false as const, error: explainFailure("Ask: deleting a conversation", err) }));
      if (!r.ok) {
        toast.error(r.error);
        return refreshThreads();
      }
      if (id === threadId) newChat();
    },
    [threadId, newChat, refreshThreads, setThreads],
  );

  const renameThreadTitle = useCallback((id: string, title: string) => {
    setThreads((prev) => prev.map((t) => (t.id === id ? { ...t, title } : t)));
    void renameThread(id, title)
      .catch((err) => ({ ok: false as const, error: explainFailure("Ask: renaming a conversation", err) }))
      .then((r) => {
        if (r.ok) return;
        toast.error(r.error);
        refreshThreads();
      });
  }, [refreshThreads, setThreads]);

  const stop = useCallback(() => {
    asking.current?.abort();
  }, []);

  const openSource = useCallback(
    (id: string, lines?: string) => {
      if (lines) seek(id, lines);
      router.push(`/directory?item=${id}`);
    },
    [router],
  );
  const openPath = useCallback((path: string) => router.push(path), [router]);

  useEffect(() => {
    const saved = canChooseModel ? getScopedItem(ASK_MODEL_KEY) : null;
    if (saved && CHAT_MODELS.some((m) => m.id === saved)) setModelId(saved);
  }, [canChooseModel]);

  useDraft("ask", input || null, setInput, !initialPrefill);

  // Cross-surface hand-off: a question pre-typed and/or an item pinned as
  // context (e.g. the reader's "Ask about this"). Applied once on mount.
  useEffect(() => {
    if (initialPrefill) {
      setInput(initialPrefill);
      inputRef.current?.focus();
    }
    if (initialAttachId) {
      fetchDirectoryItemByIdAction(initialAttachId)
        .then((item) => {
          if (item) {
            setContextItems((prev) =>
              prev.some((p) => p.id === item.id) ? prev : [...prev, { id: item.id, title: item.title, kind: item.kind }],
            );
          }
        })
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function chooseModel(id: string) {
    setModelId(id);
    setScopedItem(ASK_MODEL_KEY, id);
  }

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !messages.length) return;
    // Someone reading earlier text is left where they are. Instant, as a
    // smooth scroll on every streamed frame is janky.
    if (following.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  /** Ensure a thread exists before persisting the first turn; returns its id. */
  const ensureThread = useCallback(
    async (firstQuestion: string): Promise<string | null> => {
      if (threadId) return threadId;
      const r = await createThread().catch((err) => ({ ok: false as const, error: explainFailure("Ask: starting a conversation", err) }));
      if (!r.ok) {
        toast.error("This conversation won't be saved", { id: "ask-unsaved", description: r.error });
        return null;
      }
      setThreadId(r.id);
      replaceUrl(`/ask?thread=${r.id}`);
      // Optimistically add to the sidebar (title filled from the first question).
      const title = firstQuestion.trim().slice(0, 80) || "New conversation";
      setThreads((prev) => [{ id: r.id, title, updatedAt: new Date().toISOString() }, ...prev]);
      return r.id;
    },
    [threadId, setThreadId, setThreads],
  );

  const run = useCallback(
    async (text: string) => {
      const question = text.trim();
      if (!question || streaming) return;
      setError(null);
      setInput("");

      const asked: Message = { id: crypto.randomUUID(), role: "user", content: question };
      const id = crypto.randomUUID();
      const show = (change: Partial<Message>) => setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...change } : m)));
      const history = historyOf(messages);
      following.current = true;
      setMessages((prev) => [...prev, asked, { id, role: "assistant", content: "" }]);
      setStreaming(true);

      // The question is kept straight away, whatever becomes of its answer.
      const threadId = await ensureThread(question);
      if (threadId) void saveMessage({ id: asked.id, threadId, role: "user", content: question });

      asking.current?.abort();
      const controller = new AbortController();
      asking.current = controller;

      let raw = "";
      const finish = ({ status: _, reading: __, ...answer }: ReturnType<typeof readAnswer>, severed = false) => {
        show({ ...answer, status: undefined, reading: undefined, severed });
        if (threadId && answer.content.trim()) {
          void saveMessage({ ...answer, id, threadId, role: "assistant", usage: answer.usage ?? null, model: modelId }).then(refreshThreads);
        }
      };
      try {
        const res = await fetch("/api/ask", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question, history, model: modelId, contextIds: contextItems.map((c) => c.id) }),
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) {
          setError(await saidIn(res));
          setMessages((prev) => prev.filter((m) => m.id !== id));
          return;
        }
        if (!res.body) throw new Error("No response body");
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let queued = false;
        let over = false;
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          raw += decoder.decode(value, { stream: true });
          if (queued) continue;
          queued = true;
          requestAnimationFrame(() => {
            queued = false;
            // The finished answer has the last word.
            if (!over) show(readAnswer(raw));
          });
        }
        over = true;
        const answer = readAnswer(raw);
        finish(answer);
        if (!answer.content.trim()) return;

        // Both can fail without anyone missing them.
        if (answer.sources?.length) {
          void post<{ doubts?: string[] }>("/api/ask/verify", { answer: answer.content, sources: answer.sources.map((s) => ({ n: s.n, id: s.directoryItemId })) }).then(
            (d) => d?.doubts?.length && show({ doubts: d.doubts }),
          );
        }
        void post<{ followups?: string[] }>("/api/ask/followups", { question, answer: answer.content }).then((d) => d?.followups?.length && show({ followups: d.followups }));
      } catch (err) {
        if ((err as Error)?.name === "AbortError") {
          // Stopped on purpose: what was written stays.
          const answer = readAnswer(raw);
          if (answer.content.trim()) finish(answer);
          else setMessages((prev) => prev.filter((m) => m.id !== id));
          return;
        }
        // The connection dropped: whatever arrived is worth keeping.
        if (isSeveredResponse(err)) return finish(readAnswer(raw), true);
        setError(err instanceof Error ? err.message : "Request failed");
        setMessages((prev) => prev.filter((m) => m.id !== id));
      } finally {
        // A conversation opened since has its own answer to wait for.
        if (asking.current === controller) setStreaming(false);
        inputRef.current?.focus({ preventScroll: true });
      }
    },
    [messages, streaming, modelId, contextItems, ensureThread, refreshThreads, setError, setMessages, setStreaming],
  );

  const settle = useCallback(
    (messageId: string, offerId: string, change: Pick<KeptOffer, "settled" | "href">) =>
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, offers: m.offers?.map((o) => (o.id === offerId ? { ...o, ...change } : o)) } : m)),
      ),
    [setMessages],
  );

  /** The only thing that has an offer done. Tapping it twice does it once (api/ask/apply). */
  const accept = useCallback(
    async (messageId: string, { settled: _, href: __, ...offer }: KeptOffer): Promise<string | null> => {
      await afterSaving();
      try {
        const res = await fetch("/api/ask/apply", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messageId, offer }) });
        const said = (await res.json().catch(() => null)) as { ok: true; href?: string } | { ok: false; error: string } | null;
        if (!said?.ok) return said?.error ?? "Couldn't do that. Try again.";
        changeSetting(offer);
        settle(messageId, offer.id, { settled: "done", href: said.href });
        router.refresh();
        return null;
      } catch (err) {
        return explainFailure("Ask: doing what was offered", err);
      }
    },
    [settle, router],
  );

  const decline = useCallback(
    (messageId: string, offer: KeptOffer) => {
      settle(messageId, offer.id, { settled: "declined" });
      void afterSaving()
        .then(() => settleOffer({ messageId, offerId: offer.id, settled: "declined" }))
        .catch(() => {});
    },
    [settle],
  );

  return (
    <div className="flex h-full min-h-0">
      {/* Desktop thread sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-border lg:flex">
        <ThreadList
          threads={threads}
          activeId={threadId}
          onSelect={selectThread}
          onNew={newChat}
          onRename={renameThreadTitle}
          onDelete={removeThread}
        />
      </aside>

      {/* Mobile drawer */}
      <div
        className={cn(
          "fixed inset-0 z-40 bg-overlay/40 transition-opacity lg:hidden",
          drawerOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={() => setDrawerOpen(false)}
        aria-hidden
      />
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-card shadow-xl transition-transform duration-200 lg:hidden",
          drawerOpen ? "translate-x-0" : "-translate-x-full",
        )}
        aria-hidden={!drawerOpen}
        inert={!drawerOpen}
      >
        <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
          <span className="text-sm font-semibold">Chats</span>
          <button onClick={() => setDrawerOpen(false)} className="rounded p-1 text-muted-foreground hover:bg-accent" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1">
          <ThreadList
            threads={threads}
            activeId={threadId}
            onSelect={selectThread}
            onNew={newChat}
            onRename={renameThreadTitle}
            onDelete={removeThread}
          />
        </div>
      </aside>

      {/* Chat pane */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header */}
        <header className="flex items-center gap-2 border-b border-border px-4 py-2.5 sm:px-6">
          <button
            onClick={() => setDrawerOpen(true)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground lg:hidden"
            aria-label="Conversations"
          >
            <Menu className="h-4 w-4" />
          </button>
          <div className="ml-auto flex items-center gap-1">
            <Button asChild size="sm" variant="ghost">
              <Link href="/settings?section=assistant&setting=memory" aria-label="What Ask remembers about you">
                <Brain />
                What it remembers
              </Link>
            </Button>
            <Button size="sm" variant="ghost" onClick={newChat} disabled={streaming} aria-label="New chat" className="lg:hidden">
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </header>

        {/* Messages */}
        <div
          ref={scrollRef}
          onScroll={({ currentTarget: el }) => {
            following.current = el.scrollHeight - el.scrollTop - el.clientHeight < 140;
          }}
          className="min-h-0 flex-1 overflow-y-auto"
        >
          <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
            {switching ? (
              <div className="flex items-center justify-center py-20 text-muted-foreground">
                <Spinner className="h-5 w-5" />
              </div>
            ) : messages.length === 0 ? (
              <Empty suggestions={suggestions} fresh={fresh} onPick={run} />
            ) : (
              <div className="space-y-7">
                {messages.map((m, i) => (
                  <div key={m.id} data-tour={m.role === "assistant" && m.content && !streaming && i === messages.length - 1 ? "answer" : undefined}>
                    <MessageBubble
                      message={m}
                      writing={streaming && i === messages.length - 1}
                      showUse={canChooseModel}
                      question={
                        m.role === "assistant" && messages[i - 1]?.role === "user"
                          ? messages[i - 1].content
                          : undefined
                      }
                      onOpenSource={openSource}
                      onOpenPath={openPath}
                      onFollowup={run}
                      onAccept={accept}
                      onDecline={decline}
                    />
                  </div>
                ))}
                {streaming && !(symbols && !messages.at(-1)?.content) && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full" style={{ background: "hsl(var(--brand))" }} />
                    {messages.at(-1)?.status ?? "Writing…"}
                  </div>
                )}
              </div>
            )}
            {error && (
              <div className="mt-4 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">
                <p className="font-medium text-destructive">Couldn&apos;t answer</p>
                <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">{error}</p>
              </div>
            )}
          </div>
        </div>

        <Composer
          input={input}
          setInput={setInput}
          inputRef={inputRef}
          streaming={streaming}
          onSubmit={() => void run(input)}
          onStop={stop}
          modelId={modelId}
          onModel={chooseModel}
          canChooseModel={canChooseModel}
          contextItems={contextItems}
          setContextItems={setContextItems}
        />
      </div>
    </div>
  );
}

/** For what an answer can do without: null when it failed. */
const post = <T,>(url: string, body: unknown): Promise<T | null> =>
  fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    .then((r) => (r.ok ? (r.json() as Promise<T>) : null))
    .catch(() => null);

function Empty({ suggestions, fresh, onPick }: { suggestions: string[]; fresh: boolean; onPick: (s: string) => void }) {
  return (
    <div data-ask-start className="flex min-h-[50vh] flex-col items-center justify-center gap-5 px-4 text-center">
      <SymbolArt art={{ kind: "empty", art: "ask" }} once="empty-ask" className="h-28 max-w-72 sm:h-40" />
      <h2 className="editorial-display text-2xl">Ask about yourself</h2>
      <p className="max-w-md text-sm text-muted-foreground">
        {fresh
          ? "It answers from your training, skills, notes and money, so it knows more with everything you add. Until then, it can help you begin."
          : "It answers from your training, sleep, skills, notes and articles, and can change things for you, like a race date, a budget or a payment, once you tap to confirm. For money, it sees monthly totals and budgets, never single payments, account names or what you hold."}
      </p>
      <div className="grid w-full max-w-2xl grid-cols-1 gap-2 sm:grid-cols-2">
        {suggestions.map((s) => (
          <button
            key={s}
            onClick={() => onPick(s)}
            className="group flex items-start gap-2.5 rounded-lg border border-border bg-card p-3 text-left text-sm text-foreground/85 transition-all hover:border-brand/40 hover:bg-accent"
          >
            <span className="flex-1 leading-snug">{s}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
