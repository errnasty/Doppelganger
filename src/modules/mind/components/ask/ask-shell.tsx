"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CitedMarkdown } from "@/components/ui/cited-markdown";
import {
  AlertTriangle,
  ArrowUp,
  BookmarkPlus,
  Bot,
  Brain,
  Check,
  CalendarDays,
  ChevronDown,
  CornerDownRight,
  Copy,
  Cpu,
  FileText,
  Globe,
  GraduationCap,
  Info,
  Loader2,
  Menu,
  Mic,
  Newspaper,
  NotebookPen,
  Paperclip,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  SlidersHorizontal,
  Square,
  ThumbsDown,
  ThumbsUp,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { createNoteAction } from "@/modules/mind/actions/directory";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { read } from "@/lib/read";
import { cn } from "@/lib/utils";
import { CHAT_MODELS, DEFAULT_CHAT_MODEL, getChatModel, isThinkingCapable } from "@/lib/ai/models";
import { ASK_MODEL_KEY, getScopedItem, setScopedItem } from "@/lib/settings";
import {
  USAGE_SENTINEL,
  WEBSOURCES_SENTINEL,
  STATUS_SENTINEL,
  AREAS_SENTINEL,
  RAGSOURCES_SENTINEL,
  NOTE_SENTINEL,
  THINKING_SENTINEL,
  displayText,
  extractFrames,
  decodeFramePayload,
} from "@/modules/mind/lib/ai/stream-markers";
import { isSeveredResponse } from "@/lib/ui/severed";
import { generateFlashcardsAction, createFlashcardAction } from "@/modules/mind/actions/review";
import { AREAS, type Area } from "@/lib/about/areas";
import { isStill } from "@/lib/ui/motion";
import { looseTail } from "@/components/symbols/field";
import { SymbolArt, useSymbolArt } from "@/components/symbols/symbol-art";
import { searchAttachableItemsAction, type AttachableItem } from "@/modules/mind/actions/ask";
import { fetchDirectoryItemByIdAction } from "@/modules/mind/actions/directory";
import {
  createThread,
  deleteThread,
  loadThread,
  renameThread,
  type ThreadMessage,
  type ThreadSummary,
} from "@/modules/mind/actions/ask-threads";
import { saveMessage } from "@/modules/mind/components/ask/save-message";
import { ThreadList } from "@/modules/mind/components/ask/thread-list";
import { parseEvents, type AgentProposal } from "@/modules/mind/lib/ai/agent/stream";
import { SourceRow, SourceBadge } from "@/components/ui/source-list";
import { useDraft } from "@/components/use-draft";
import { explainFailure } from "@/lib/problems/browser";
import { toast } from "@/lib/toast";
import { hasKept, keep, keptValue, useKept } from "@/lib/ui/kept";
import { replaceUrl } from "@/lib/ui/replace-url";
import { isEnter } from "@/lib/ui/keys";
import { saidIn } from "@/lib/ui/said";

type Source = {
  n: number;
  directoryItemId: string;
  title: string;
  kind: "saved_article" | "uploaded_document" | "user_note";
  similarity: number;
  /** Set when the item was reached by traversing links/tags/folders rather than
   *  by matching the question — carries the relationship, e.g. 'linked from "X"'. */
  via?: string;
};

type Usage = { promptTokens: number; completionTokens: number; totalTokens: number };
type WebSource = { title: string; url: string };
/** What a stream carries besides the answer's text. */
type Frames = { rest: string; statusLabel?: string; reading?: Tab[]; sources?: Source[]; areas?: Area[]; thinking?: string; notes?: string[] };
type StudyPlanResult = {
  itemId: string;
  title: string;
  taskCount: number;
  fromISO: string;
  toISO: string;
};

type Verification =
  | "loading"
  | { verdict: "supported" | "partial" | "unsupported" | "unknown"; issues: string[] };

type AgentStep = { id: string; label: string; done: boolean };

type ProposalStatus = "pending" | "applying" | "applied" | "discarded" | "error";
type ProposalItem = AgentProposal & { status: ProposalStatus; error?: string };

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
  webSources?: WebSource[];
  /** Which of the person's own figures the answer looked at. */
  areas?: Area[];
  /** The tabs it's looking in while it works on the answer. */
  reading?: Tab[];
  /** How it was answered, when that differs from what was asked for. */
  notes?: string[];
  usage?: Usage;
  plan?: StudyPlanResult;
  followups?: string[];
  verification?: Verification;
  steps?: AgentStep[];
  /** Streamed reasoning text (Claude extended thinking / OpenRouter reasoning). */
  thinking?: string;
  /** Short progress label shown before any answer text has arrived. */
  status?: string;
  /** The connection dropped mid-stream — content may be incomplete. */
  severed?: boolean;
  proposals?: ProposalItem[];
};

/** The tabs whose colours the logo takes on while Ask works. Skills are Home's, which has no colour of its own. */
type Tab = "body" | "mind" | "money" | "ask";
const TAB_OF: Partial<Record<Area, Tab>> = { body: "body", study: "mind", money: "money" };
const tabsOf = (areas: Area[]) => areas.flatMap((area) => TAB_OF[area] ?? []);

/** What's being read right now, as far as is known: from the answer's own notes, or the agent's last step. */
function tabsRead({ reading, steps }: Message): Tab[] {
  if (reading?.length) return reading;
  const step = steps?.findLast((s) => !s.done)?.label;
  if (step?.startsWith("Searching your library")) return ["mind"];
  const named = step ? tabsOf((Object.keys(AREAS) as Area[]).filter((area) => step.includes(area))) : [];
  return named.length ? named : ["ask"];
}

/** Strip every inline frame (status/rag-sources/thinking) out of a raw ask
 *  stream chunk, returning the plain-text remainder plus whatever each frame
 *  carried. Safe to call repeatedly over the same growing buffer — see
 *  extractFrames in stream-markers.ts. */
function stripInlineFrames(raw: string): Frames {
  const { payloads: statusPayloads, rest: r1 } = extractFrames(raw, STATUS_SENTINEL);
  const { payloads: ragPayloads, rest: r2 } = extractFrames(r1, RAGSOURCES_SENTINEL);
  const { payloads: areaPayloads, rest: r3 } = extractFrames(r2, AREAS_SENTINEL);
  const { payloads: thinkingPayloads, rest: r4 } = extractFrames(r3, THINKING_SENTINEL);
  const { payloads: notePayloads, rest: r5 } = extractFrames(r4, NOTE_SENTINEL);

  let statusLabel: string | undefined;
  let reading: Tab[] | undefined;
  if (statusPayloads.length) {
    try {
      const s = decodeFramePayload<{ stage?: string; areas?: Area[] }>(statusPayloads[statusPayloads.length - 1]);
      statusLabel = s.stage === "retrieving" ? "Searching your library…" : s.stage === "looking" ? "Looking through your data…" : undefined;
      reading = s.stage === "retrieving" ? ["mind"] : tabsOf(s.areas ?? []);
    } catch {
      // ignore
    }
  }
  let sources: Source[] | undefined;
  if (ragPayloads.length) {
    try {
      sources = decodeFramePayload<Source[]>(ragPayloads[0]);
    } catch {
      // ignore
    }
  }
  let areas: Area[] | undefined;
  if (areaPayloads.length) {
    try {
      areas = decodeFramePayload<Area[]>(areaPayloads[0]);
    } catch {
      // ignore
    }
  }
  let thinking: string | undefined;
  if (thinkingPayloads.length) {
    thinking = thinkingPayloads
      .map((p) => {
        try {
          return decodeFramePayload<string>(p);
        } catch {
          return "";
        }
      })
      .join("");
  }
  const notes = notePayloads.flatMap((p) => {
    try {
      return [decodeFramePayload<string>(p)];
    } catch {
      return [];
    }
  });
  return { rest: r5, statusLabel, reading, sources, areas, thinking, notes };
}


/** Hydrate a persisted message into the client shape. */
function hydrate(m: ThreadMessage): Message {
  return {
    id: m.id,
    role: m.role,
    content: m.content,
    sources: m.sources.length ? m.sources : undefined,
    webSources: m.webSources.length ? m.webSources : undefined,
    areas: m.areas.length ? m.areas : undefined,
    notes: m.notes.length ? m.notes : undefined,
    usage: m.usage ?? undefined,
  };
}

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

/** Numbered footnote block for an answer's sources (shared by Copy + Save-as-note). */
function answerToMarkdown(message: Message): string {
  let md = message.content ?? "";
  const foot: string[] = [];
  if (message.sources?.length) for (const s of message.sources) foot.push(`[${s.n}] ${s.title}`);
  if (message.webSources?.length) for (const s of message.webSources) foot.push(`- ${s.title} — ${s.url}`);
  if (foot.length) md += `\n\n## Sources\n${foot.join("\n")}`;
  return md;
}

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
  const [web, setWeb] = useState(false);
  const [agentMode, setAgentMode] = useState(false);
  const [verifyMode, setVerifyMode] = useState(false);
  const [showThinking, setShowThinking] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [studyMode, setStudyMode] = useState(false);
  const [deadline, setDeadline] = useState("");
  const [hoursPerWeek, setHoursPerWeek] = useState("5");
  const [listening, setListening] = useState(false);
  const [contextItems, setContextItems] = useState<AttachableItem[]>([]);
  const [attachOpen, setAttachOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const voiceBaseRef = useRef("");
  const voiceSupported = useMemo(() => getSpeechRecognition() !== null, []);

  useEffect(() => () => recognitionRef.current?.stop(), []);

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

  // Voice dictation.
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
  }, [listening, input]);

  const stop = useCallback(() => {
    asking.current?.abort();
  }, []);

  const openSource = useCallback((id: string) => router.push(`/directory?item=${id}`), [router]);
  const openPath = useCallback((path: string) => router.push(path), [router]);

  useEffect(() => {
    const saved = canChooseModel ? getScopedItem(ASK_MODEL_KEY) : null;
    if (saved && CHAT_MODELS.some((m) => m.id === saved)) setModelId(saved);
  }, [canChooseModel]);

  // Switching to a model that can't stream reasoning turns the toggle off,
  // rather than leaving it silently ignored.
  useEffect(() => {
    if (!isThinkingCapable(modelId)) setShowThinking(false);
  }, [modelId]);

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

  const refreshMemory = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    const toastId = toast.loading("Indexing your library…");
    try {
      const res = await fetch("/api/embeddings/backfill", { method: "POST", cache: "no-store" });
      if (!res.ok || !res.body) {
        toast.error(await saidIn(res), { id: toastId });
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        const lines = acc.split("\n").filter((l) => l && !l.startsWith("DONE") && l !== "·");
        const last = lines[lines.length - 1]?.replace(/·/g, "").trim();
        if (last) toast.loading(last, { id: toastId });
      }
      const doneLine = acc.split("\n").find((l) => l.startsWith("DONE "));
      if (doneLine) {
        const data = JSON.parse(doneLine.slice(5)) as {
          ok: boolean;
          articlesEmbedded?: number;
          chunksEmbedded?: number;
          notesEmbedded?: number;
          failed?: number;
          errors?: string[];
          error?: string;
        };
        if (data.ok) {
          const parts = [
            (data.articlesEmbedded ?? 0) > 0 ? `${data.articlesEmbedded} articles` : null,
            (data.chunksEmbedded ?? 0) > 0 ? `${data.chunksEmbedded} doc chunks` : null,
            (data.notesEmbedded ?? 0) > 0 ? `${data.notesEmbedded} notes` : null,
          ].filter(Boolean);
          const failNote = (data.failed ?? 0) > 0 ? ` · ${data.failed} skipped` : "";
          toast.success(
            parts.length > 0 ? `Indexed ${parts.join(", ")}${failNote}` : "Memory is already up to date",
            { id: toastId },
          );
          if (data.errors && data.errors.length > 0) console.warn("Backfill phase errors:", data.errors);
        } else {
          toast.error(data.error ?? "Backfill failed", { id: toastId });
        }
      } else {
        toast.success("Memory refresh finished", { id: toastId });
      }
    } catch (err) {
      toast.failure(err, "Backfill failed", { id: toastId });
    } finally {
      setRefreshing(false);
    }
  }, [refreshing]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !messages.length) return;
    // Only auto-scroll when the user is already near the bottom, so streaming
    // updates don't yank the view while they read earlier text. Instant, not
    // smooth — animating a smooth scroll on every streamed frame is janky.
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 140) {
      el.scrollTop = el.scrollHeight;
    }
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

  const send = useCallback(
    async (question: string) => {
      const trimmed = question.trim();
      if (!trimmed || streaming) return;
      setError(null);
      setInput("");

      const userMessage: Message = { id: crypto.randomUUID(), role: "user", content: trimmed };
      const assistantId = crypto.randomUUID();
      const assistantPlaceholder: Message = { id: assistantId, role: "assistant", content: "" };
      const history = messages.map((m) => ({ role: m.role, content: m.content }));

      setMessages((prev) => [...prev, userMessage, assistantPlaceholder]);
      setStreaming(true);

      // Persist the user turn immediately (survives a mid-stream failure).
      const tid = await ensureThread(trimmed);
      if (tid) void saveMessage({ id: userMessage.id, threadId: tid, role: "user", content: trimmed });

      asking.current?.abort();
      const controller = new AbortController();
      asking.current = controller;

      // Hoisted above the try so a severed connection (thrown before or
      // during the read loop) still has whatever streamed so far to show.
      let acc = "";
      let latestSources: Source[] = [];
      let latestAreas: Area[] = [];
      let latestThinking = "";
      let latestNotes: string[] = [];

      try {
        const res = await fetch("/api/ask", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            question: trimmed,
            history,
            model: modelId,
            web,
            contextIds: contextItems.map((c) => c.id),
            thinking: showThinking,
          }),
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) {
          setError(await saidIn(res));
          setMessages((prev) => prev.filter((m) => m.id !== assistantId));
          return;
        }

        if (!res.body) throw new Error("No response body");
        const reader = res.body.getReader();
        const decoder = new TextDecoder();

        let frameQueued = false;
        const flush = () => {
          frameQueued = false;
          const { rest, statusLabel, reading, sources, areas, thinking, notes } = stripInlineFrames(acc);
          if (sources) latestSources = sources;
          if (areas) latestAreas = areas;
          if (notes) latestNotes = notes;
          if (thinking !== undefined) latestThinking = thinking;
          const display = displayText(rest);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, content: display, thinking: latestThinking || undefined, notes: latestNotes, status: display ? undefined : statusLabel, reading }
                : m,
            ),
          );
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          acc += decoder.decode(value, { stream: true });
          if (!frameQueued) {
            frameQueued = true;
            requestAnimationFrame(flush);
          }
        }
        flush();

        const { rest: stripped } = stripInlineFrames(acc);
        let usage: Usage | undefined;
        let webSources: WebSource[] | undefined;
        const wIdx = stripped.indexOf(WEBSOURCES_SENTINEL);
        const uIdx = stripped.indexOf(USAGE_SENTINEL);
        if (wIdx >= 0) {
          const end = uIdx > wIdx ? uIdx : stripped.length;
          try {
            webSources = JSON.parse(stripped.slice(wIdx + WEBSOURCES_SENTINEL.length, end)) as WebSource[];
          } catch {
            // ignore
          }
        }
        if (uIdx >= 0) {
          try {
            usage = JSON.parse(stripped.slice(uIdx + USAGE_SENTINEL.length)) as Usage;
          } catch {
            // ignore
          }
        }
        const sources = latestSources;
        setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, sources, webSources, areas: latestAreas, usage } : m)));

        const finalAnswer = displayText(stripped);

        // Opt-in faithfulness check — verify the answer against its cited
        // library sources (non-blocking, fail-soft).
        if (verifyMode && (sources.length > 0 || latestAreas.length > 0) && finalAnswer.trim()) {
          setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, verification: "loading" } : m)));
          void fetch("/api/ask/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ answer: finalAnswer, sourceIds: sources.map((s) => s.directoryItemId), areas: latestAreas }),
          })
            .then((r) => r.json())
            .then((v: { verdict?: string; issues?: string[] }) => {
              const verdict = (["supported", "partial", "unsupported"].includes(v.verdict ?? "")
                ? v.verdict
                : "unknown") as "supported" | "partial" | "unsupported" | "unknown";
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, verification: { verdict, issues: v.issues ?? [] } } : m,
                ),
              );
            })
            .catch(() => {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, verification: { verdict: "unknown", issues: [] } } : m,
                ),
              );
            });
        }
        // Persist the assistant turn + bump this thread to the top of the list.
        if (tid && finalAnswer.trim()) {
          void saveMessage({
            id: assistantId,
            threadId: tid,
            role: "assistant",
            content: finalAnswer,
            sources,
            webSources,
            areas: latestAreas,
            notes: latestNotes,
            usage: usage ?? null,
            model: modelId,
          }).then(() => refreshThreads());
        }

        // Suggested follow-ups (non-blocking, fail-soft).
        if (finalAnswer.trim()) {
          void fetch("/api/ask/followups", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ question: trimmed, answer: finalAnswer }),
          })
            .then((r) => r.json())
            .then((d) => {
              if (Array.isArray(d?.followups) && d.followups.length) {
                setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, followups: d.followups } : m)));
              }
            })
            .catch(() => {});
        }
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        if (isSeveredResponse(err)) {
          // Connection dropped mid-stream — keep whatever answer text
          // arrived instead of wiping it and showing a scary error.
          const { rest } = stripInlineFrames(acc);
          const partial = displayText(rest);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, content: partial || m.content, sources: latestSources.length ? latestSources : m.sources, areas: latestAreas, severed: true, status: undefined }
                : m,
            ),
          );
          if (tid && partial.trim()) {
            void saveMessage({
              id: assistantId,
              threadId: tid,
              role: "assistant",
              content: partial,
              sources: latestSources,
              webSources: undefined,
              areas: latestAreas,
              notes: latestNotes,
              usage: null,
              model: modelId,
            }).then(() => refreshThreads());
          }
          return;
        }
        setError(err instanceof Error ? err.message : "Request failed");
        setMessages((prev) => prev.filter((m) => m.id !== assistantId));
      } finally {
        setStreaming(false);
        inputRef.current?.focus();
      }
    },
    [messages, streaming, modelId, web, verifyMode, showThinking, contextItems, ensureThread, refreshThreads, setError, setMessages, setStreaming],
  );

  const sendStudyPlan = useCallback(
    async (goal: string) => {
      const trimmed = goal.trim();
      if (!trimmed || streaming) return;
      setError(null);
      setInput("");
      const userMessage: Message = { id: crypto.randomUUID(), role: "user", content: trimmed };
      setMessages((prev) => [...prev, userMessage]);
      setStreaming(true);

      asking.current?.abort();
      const controller = new AbortController();
      asking.current = controller;

      try {
        const res = await fetch("/api/study-plan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            goal: trimmed,
            deadline: deadline || undefined,
            hoursPerWeek: Number(hoursPerWeek) || undefined,
          }),
          cache: "no-store",
          signal: controller.signal,
        });
        const data = (await res.json().catch(() => ({}))) as Partial<StudyPlanResult> & {
          ok?: boolean;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.itemId) {
          setError(data.error || `HTTP ${res.status}`);
          return;
        }
        const plan: StudyPlanResult = {
          itemId: data.itemId,
          title: data.title ?? "Study plan",
          taskCount: data.taskCount ?? 0,
          fromISO: data.fromISO ?? "",
          toISO: data.toISO ?? "",
        };
        setMessages((prev) => [...prev, { id: crypto.randomUUID(), role: "assistant", content: "", plan }]);
        void generateFlashcardsAction(plan.itemId).catch(() => {});
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Request failed");
      } finally {
        setStreaming(false);
        inputRef.current?.focus();
      }
    },
    [streaming, deadline, hoursPerWeek, setError, setMessages, setStreaming],
  );

  // Agent turn: a multi-step tool loop (/api/agent) streaming NDJSON events —
  // text deltas + tool-step chips. Persists like a normal turn.
  const sendAgent = useCallback(
    async (question: string) => {
      const trimmed = question.trim();
      if (!trimmed || streaming) return;
      setError(null);
      setInput("");
      const userMessage: Message = { id: crypto.randomUUID(), role: "user", content: trimmed };
      const assistantId = crypto.randomUUID();
      setMessages((prev) => [...prev, userMessage, { id: assistantId, role: "assistant", content: "", steps: [] }]);
      setStreaming(true);
      const history = messages.map((m) => ({ role: m.role, content: m.content }));

      const tid = await ensureThread(trimmed);
      if (tid) void saveMessage({ id: userMessage.id, threadId: tid, role: "user", content: trimmed });

      asking.current?.abort();
      const controller = new AbortController();
      asking.current = controller;

      // Hoisted above the try so a severed connection still has whatever
      // streamed so far to show.
      let text = "";
      let sources: Source[] = [];
      let areas: Area[] = [];
      let thinkingText = "";
      const steps: AgentStep[] = [];
      const proposals: ProposalItem[] = [];

      try {
        const res = await fetch("/api/agent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question: trimmed, history, model: modelId, thinking: showThinking }),
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) {
          setError(await saidIn(res));
          setMessages((prev) => prev.filter((m) => m.id !== assistantId));
          return;
        }
        if (!res.body) throw new Error("No response body");
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = "";
        let usage: Usage | undefined;

        let frameQueued = false;
        const flush = () => {
          frameQueued = false;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, content: text, steps: [...steps], thinking: thinkingText || undefined, proposals: [...proposals] }
                : m,
            ),
          );
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const { events, rest } = parseEvents(buf);
          buf = rest;
          for (const e of events) {
            if (e.type === "text") text += e.delta;
            else if (e.type === "thinking") thinkingText += e.delta;
            else if (e.type === "tool") {
              if (e.status === "start") steps.push({ id: e.id, label: e.label, done: false });
              else {
                const s = steps.find((x) => x.id === e.id);
                if (s) s.done = true;
              }
            } else if (e.type === "sources") {
              sources = e.sources.map((s) => ({
                n: s.n,
                directoryItemId: s.directoryItemId,
                title: s.title,
                kind: s.kind,
                similarity: s.similarity,
              }));
            } else if (e.type === "areas") areas = e.areas;
            else if (e.type === "usage") usage = e.usage;
            else if (e.type === "note") toast.message(e.message);
            else if (e.type === "proposal") proposals.push({ ...e.proposal, status: "pending" });
            else if (e.type === "error") setError(e.message);
          }
          if (!frameQueued) {
            frameQueued = true;
            requestAnimationFrame(flush);
          }
        }
        flush();
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? { ...m, content: text, steps, sources: sources.length ? sources : undefined, areas, usage, thinking: thinkingText || undefined, proposals }
              : m,
          ),
        );
        if (tid && text.trim()) {
          void saveMessage({ id: assistantId, threadId: tid, role: "assistant", content: text, sources, areas, usage: usage ?? null, model: modelId }).then(() => refreshThreads());
        }
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        if (isSeveredResponse(err)) {
          // Connection dropped mid-stream — keep whatever text/steps/proposals
          // arrived instead of wiping the turn and showing a scary error.
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, content: text, steps, sources: sources.length ? sources : undefined, areas, thinking: thinkingText || undefined, proposals, severed: true }
                : m,
            ),
          );
          if (tid && text.trim()) {
            void saveMessage({ id: assistantId, threadId: tid, role: "assistant", content: text, sources, areas, usage: null, model: modelId }).then(() => refreshThreads());
          }
          return;
        }
        setError(err instanceof Error ? err.message : "Request failed");
        setMessages((prev) => prev.filter((m) => m.id !== assistantId));
      } finally {
        setStreaming(false);
        inputRef.current?.focus();
      }
    },
    [messages, streaming, modelId, showThinking, ensureThread, refreshThreads, setError, setMessages, setStreaming],
  );

  // Single dispatcher so suggestions, follow-ups, and the composer all honor
  // the active mode (study plan / agent / plain ask).
  const run = useCallback(
    (text: string) => {
      if (studyMode) sendStudyPlan(text);
      else if (agentMode) sendAgent(text);
      else send(text);
    },
    [studyMode, agentMode, sendStudyPlan, sendAgent, send],
  );

  function submit() {
    run(input);
  }

  // Approve/Discard for an agent-proposed Directory write. Nothing was
  // mutated when the proposal streamed in — Approve is the only thing that
  // actually calls /api/agent/apply.
  const setProposalStatus = useCallback(
    (messageId: string, proposalId: string, patch: { status: ProposalStatus; error?: string }) => {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? {
                ...m,
                proposals: m.proposals?.map((p) =>
                  p.id === proposalId ? ({ ...p, ...patch } as ProposalItem) : p,
                ),
              }
            : m,
        ),
      );
    },
    [setMessages],
  );

  const approveProposal = useCallback(
    async (messageId: string, proposal: ProposalItem) => {
      setProposalStatus(messageId, proposal.id, { status: "applying" });
      try {
        const res = await fetch("/api/agent/apply", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ proposal }),
        });
        const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
        if (res.ok && data.ok !== false) {
          setProposalStatus(messageId, proposal.id, { status: "applied" });
          toast.success("Change applied");
        } else {
          setProposalStatus(messageId, proposal.id, { status: "error", error: data.error ?? "Couldn't apply that change" });
          toast.error(data.error ?? "Couldn't apply that change");
        }
      } catch (err) {
        setProposalStatus(messageId, proposal.id, { status: "error", error: "Couldn't apply that change" });
        toast.failure(err, "Couldn't apply that change");
      }
    },
    [setProposalStatus],
  );

  const discardProposal = useCallback(
    (messageId: string, proposalId: string) => {
      setProposalStatus(messageId, proposalId, { status: "discarded" });
    },
    [setProposalStatus],
  );

  const activeToolCount =
    (web ? 1 : 0) +
    (agentMode ? 1 : 0) +
    (studyMode ? 1 : 0) +
    (verifyMode ? 1 : 0) +
    (showThinking ? 1 : 0) +
    (contextItems.length > 0 ? 1 : 0);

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
            <Button
              size="sm"
              variant="ghost"
              onClick={refreshMemory}
              disabled={refreshing}
              title="Re-read your notes, documents and articles so Ask knows the latest"
              aria-label="Refresh memory"
            >
              {refreshing ? <Loader2 className="h-3.5 w-3.5 animate-spin sm:mr-1.5" /> : <RefreshCw className="h-3.5 w-3.5 sm:mr-1.5" />}
              <span className="hidden sm:inline">Refresh memory</span>
            </Button>
            <Button size="sm" variant="ghost" onClick={newChat} disabled={streaming} title="New chat" className="lg:hidden">
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </header>

        {/* Messages */}
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
            {switching ? (
              <div className="flex items-center justify-center py-20 text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            ) : messages.length === 0 ? (
              <Empty suggestions={suggestions} fresh={fresh} onPick={run} />
            ) : (
              <div className="space-y-7">
                {messages.map((m, i) => (
                  <MessageBubble
                    key={m.id}
                    message={m}
                    writing={streaming && i === messages.length - 1}
                    question={
                      m.role === "assistant" && messages[i - 1]?.role === "user"
                        ? messages[i - 1].content
                        : undefined
                    }
                    onOpenSource={openSource}
                    onOpenPath={openPath}
                    onFollowup={run}
                    onApproveProposal={approveProposal}
                    onDiscardProposal={discardProposal}
                  />
                ))}
                {streaming && !(symbols && !messages.at(-1)?.content) && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full" style={{ background: "hsl(var(--brand))" }} />
                    Thinking…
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

        {/* Composer */}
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
                      title="Remove"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            {studyMode && (
              <div className="mb-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                <label className="flex items-center gap-1.5">
                  Deadline
                  <input
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    disabled={streaming}
                    className="h-7 rounded-md border border-border bg-background px-2 text-foreground"
                  />
                </label>
                <label className="flex items-center gap-1.5">
                  Hours / week
                  <input
                    type="number"
                    min={1}
                    max={40}
                    value={hoursPerWeek}
                    onChange={(e) => setHoursPerWeek(e.target.value)}
                    disabled={streaming}
                    className="h-7 w-16 rounded-md border border-border bg-background px-2 text-foreground tabular-nums"
                  />
                </label>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                submit();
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
                    submit();
                  }
                }}
                placeholder={
                  studyMode ? "Describe your study goal… e.g. Master React hooks" : "Ask about you or your notes…"
                }
                className="min-h-[56px] resize-none border-0 bg-transparent px-3.5 pt-3 pb-12 text-body shadow-none focus-visible:ring-0"
                disabled={streaming}
              />
              {/* Composer toolbar (inside the input frame) */}
              <div className="absolute inset-x-2 bottom-2 flex items-center gap-1.5">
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
                        <DropdownMenuItem key={m.id} onClick={() => chooseModel(m.id)} className="flex items-center justify-between gap-2">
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

                {/* Tools (Web / Study plan / Voice / Context) consolidated so the
                    composer stays uncluttered on mobile. */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      size="sm"
                      variant={activeToolCount > 0 ? "brand" : "ghost"}
                      className="h-7 gap-1 px-2 text-xs"
                      disabled={streaming}
                      title="Tools"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Tools</span>
                      {activeToolCount > 0 && <span className="tabular-nums">· {activeToolCount}</span>}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" side="top" className="w-56">
                    <DropdownMenuLabel>Tools</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onSelect={(e) => {
                        e.preventDefault();
                        setAgentMode((a) => {
                          if (!a) setStudyMode(false);
                          return !a;
                        });
                      }}
                      className="justify-between"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Bot className="h-3.5 w-3.5" /> Agent (multi-step)
                      </span>
                      {agentMode && <Check className="h-3.5 w-3.5" style={{ color: "hsl(var(--brand))" }} />}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={(e) => {
                        e.preventDefault();
                        if (!studyMode) setWeb((w) => !w);
                      }}
                      className="justify-between"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Globe className="h-3.5 w-3.5" /> Web search
                        {agentMode && <span className="text-2xs text-muted-foreground">(built in)</span>}
                      </span>
                      {web && !agentMode && <Check className="h-3.5 w-3.5" style={{ color: "hsl(var(--brand))" }} />}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={(e) => {
                        e.preventDefault();
                        setVerifyMode((v) => !v);
                      }}
                      className="justify-between"
                    >
                      <span className="inline-flex items-center gap-2">
                        <ShieldCheck className="h-3.5 w-3.5" /> Verify answers
                      </span>
                      {verifyMode && <Check className="h-3.5 w-3.5" style={{ color: "hsl(var(--brand))" }} />}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={!isThinkingCapable(modelId)}
                      onSelect={(e) => {
                        e.preventDefault();
                        if (isThinkingCapable(modelId)) setShowThinking((v) => !v);
                      }}
                      className={cn("justify-between", !isThinkingCapable(modelId) && "opacity-50")}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Brain className="h-3.5 w-3.5" /> Show thinking
                        {!isThinkingCapable(modelId) && (
                          <span className="text-2xs text-muted-foreground">(not supported)</span>
                        )}
                      </span>
                      {showThinking && <Check className="h-3.5 w-3.5" style={{ color: "hsl(var(--brand))" }} />}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={(e) => {
                        e.preventDefault();
                        setStudyMode((s) => {
                          if (!s) setAgentMode(false);
                          return !s;
                        });
                      }}
                      className="justify-between"
                    >
                      <span className="inline-flex items-center gap-2">
                        <GraduationCap className="h-3.5 w-3.5" /> Study plan
                      </span>
                      {studyMode && <Check className="h-3.5 w-3.5" style={{ color: "hsl(var(--brand))" }} />}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={(e) => {
                        e.preventDefault();
                        setAttachOpen((v) => !v);
                      }}
                      className="justify-between"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Paperclip className="h-3.5 w-3.5" /> Attach context
                      </span>
                      {contextItems.length > 0 && <span className="text-2xs tabular-nums text-muted-foreground">{contextItems.length}</span>}
                    </DropdownMenuItem>
                    {voiceSupported && (
                      <DropdownMenuItem
                        onSelect={(e) => {
                          e.preventDefault();
                          toggleVoice();
                        }}
                        className="justify-between"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Mic className={cn("h-3.5 w-3.5", listening && "animate-pulse")} /> {listening ? "Listening…" : "Voice"}
                        </span>
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>

                <div className="ml-auto">
                  {streaming ? (
                    <Button type="button" size="icon" variant="brand" className="h-8 w-8" onClick={stop} title="Stop generating">
                      <Square className="h-3 w-3 fill-current" />
                    </Button>
                  ) : (
                    <Button type="submit" size="icon" variant="brand" className="h-8 w-8" disabled={!input.trim()} title="Send (Enter)">
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            </form>
            <p className="mt-1.5 hidden text-center text-xs text-muted-foreground [@media(hover:hover)]:block">
              Enter to send, Shift+Enter for a new line
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function Empty({ suggestions, fresh, onPick }: { suggestions: string[]; fresh: boolean; onPick: (s: string) => void }) {
  return (
    <div data-ask-start className="flex min-h-[50vh] flex-col items-center justify-center gap-5 px-4 text-center">
      <SymbolArt art={{ kind: "empty", art: "ask" }} once="empty-ask" className="h-28 max-w-72 sm:h-40" />
      <h2 className="editorial-display text-2xl">Ask about yourself</h2>
      <p className="max-w-md text-sm text-muted-foreground">
        {fresh
          ? "It answers from your training, skills, notes and money, so it knows more with everything you add. Until then, it can help you begin."
          : "Your training, sleep, skills, study, notes and articles. For money, it sees monthly totals and budgets, never single payments, account names or what you hold."}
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
        <button onClick={onClose} className="rounded p-1 text-muted-foreground hover:bg-accent" title="Close">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="max-h-44 overflow-y-auto">
        {loading ? (
          <div className="flex items-center gap-2 px-2 py-3 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Searching…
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

const ACTION_BTN =
  "inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground";

/** Grounding-strength meter — blends source count with average similarity. */
function GroundingMeter({ message }: { message: Message }) {
  const sources = message.sources ?? [];
  const web = message.webSources ?? [];
  // Judged by match with the library, which says nothing about one's own figures.
  if (message.areas?.length) return null;
  if (sources.length === 0 && web.length === 0) {
    return (
      <span
        className="inline-flex items-center gap-1 text-xs text-muted-foreground"
        title="No sources were cited for this answer"
      >
        Ungrounded
      </span>
    );
  }
  // Only directly-matched sources carry a cosine similarity. Averaging a
  // traversal score in with them would report a grounding strength that no
  // measurement backs.
  const matched = sources.filter((s) => !s.via);
  const avgSim = matched.length ? matched.reduce((s, x) => s + x.similarity, 0) / matched.length : 0;
  let filled: number;
  if (sources.length === 0) {
    filled = 2; // web-only
  } else {
    const countPart = (Math.min(sources.length, 4) / 4) * 2;
    const simPart = avgSim * 3;
    filled = Math.max(1, Math.min(5, Math.round(countPart + simPart)));
  }
  const label = filled >= 4 ? "Strong" : filled >= 3 ? "Moderate" : "Weak";
  const tip =
    sources.length > 0
      ? `${label} grounding · ${sources.length} ${sources.length === 1 ? "source" : "sources"} · avg ${Math.round(avgSim * 100)}% match`
      : `${label} grounding · ${web.length} web ${web.length === 1 ? "source" : "sources"}`;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground" title={tip}>
      <span className="flex items-end gap-[2px]" aria-hidden>
        {[0, 1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className="w-[3px] rounded-sm"
            style={{
              height: `${4 + i * 2}px`,
              background: i < filled ? "hsl(var(--brand))" : "hsl(var(--muted-foreground) / 0.25)",
            }}
          />
        ))}
      </span>
      {label}
    </span>
  );
}

/** Faithfulness badge — result of the opt-in verify pass against cited sources. */
function VerificationBadge({ verification }: { verification: Verification }) {
  const base = "inline-flex items-center gap-1 text-xs";
  if (verification === "loading") {
    return (
      <span className={cn(base, "text-muted-foreground")}>
        <Loader2 className="h-2.5 w-2.5 animate-spin" /> Verifying
      </span>
    );
  }
  const { verdict, issues } = verification;
  if (verdict === "supported") {
    return (
      <span className={cn(base, "text-brand")} title="Every claim is supported by the cited sources">
        <ShieldCheck className="h-3 w-3" /> Verified
      </span>
    );
  }
  if (verdict === "unknown") {
    return (
      <span className={cn(base, "text-muted-foreground")} title="Couldn't verify this answer against sources">
        <ShieldAlert className="h-3 w-3" /> Unverified
      </span>
    );
  }
  const tip = issues.length ? issues.join("\n• ") : "Some claims go beyond the cited sources";
  return (
    <span
      className={cn(base, verdict === "unsupported" ? "text-destructive" : "text-warning")}
      title={`• ${tip}`}
    >
      <ShieldAlert className="h-3 w-3" /> {verdict === "unsupported" ? "Unsupported" : "Partly supported"}
      {issues.length > 0 && <span className="tabular-nums">· {issues.length}</span>}
    </span>
  );
}

/** Per-message action row: copy, save as note, save as flashcard, feedback. */
function MessageActions({ message, question }: { message: Message; question?: string }) {
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [carding, setCarding] = useState(false);
  const [carded, setCarded] = useState(false);
  const [vote, setVote] = useState<"up" | "down" | null>(null);

  async function saveAsCard() {
    if (carding || carded || !question) return;
    setCarding(true);
    try {
      const res = await createFlashcardAction({
        question: question.slice(0, 300),
        answer: answerToMarkdown(message).slice(0, 2000),
      });
      if (res.ok) {
        setCarded(true);
        toast.success("Flashcard added to your review deck");
      } else {
        toast.error(res.error ?? "Couldn't create flashcard");
      }
    } catch (err) {
      toast.failure(err, "Couldn't create flashcard");
    } finally {
      setCarding(false);
    }
  }

  function copy() {
    navigator.clipboard
      ?.writeText(answerToMarkdown(message))
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      })
      .catch(() => {});
  }

  async function saveAsNote() {
    if (saving || saved) return;
    setSaving(true);
    const firstLine =
      (message.content ?? "")
        .split("\n")
        .map((l) => l.replace(/^#+\s*/, "").trim())
        .find((l) => l.length > 0) ?? "Saved answer";
    const title = firstLine.length > 80 ? `${firstLine.slice(0, 80)}…` : firstLine;
    try {
      const res = await createNoteAction({ title, content: answerToMarkdown(message) });
      if (res.ok) {
        setSaved(true);
        toast.success("Saved to your notes");
      } else {
        toast.error(res.error ?? "Couldn't save note");
      }
    } catch (err) {
      toast.failure(err, "Couldn't save note");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-1 border-t border-border pt-2">
      <button onClick={copy} title="Copy as Markdown" className={ACTION_BTN}>
        {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
        {copied ? "Copied" : "Copy"}
      </button>
      <button onClick={saveAsNote} disabled={saving || saved} title="Save this answer as a note" className={ACTION_BTN}>
        {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : saved ? <Check className="h-3 w-3" /> : <BookmarkPlus className="h-3 w-3" />}
        {saved ? "Saved" : "Save as note"}
      </button>
      {question && (
        <button
          onClick={saveAsCard}
          disabled={carding || carded}
          title="Turn this Q&A into a flashcard (your question = the front)"
          className={ACTION_BTN}
        >
          {carding ? <Loader2 className="h-3 w-3 animate-spin" /> : carded ? <Check className="h-3 w-3" /> : <Brain className="h-3 w-3" />}
          {carded ? "Card added" : "Make flashcard"}
        </button>
      )}
      <div className="ml-auto flex items-center gap-0.5">
        <button
          onClick={() => setVote((v) => (v === "up" ? null : "up"))}
          title="Helpful"
          aria-pressed={vote === "up"}
          className={cn(ACTION_BTN, vote === "up" && "text-brand")}
        >
          <ThumbsUp className="h-3 w-3" />
        </button>
        <button
          onClick={() => setVote((v) => (v === "down" ? null : "down"))}
          title="Not helpful"
          aria-pressed={vote === "down"}
          className={cn(ACTION_BTN, vote === "down" && "text-destructive")}
        >
          <ThumbsDown className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}

const MessageBubble = memo(function MessageBubble({
  message,
  writing,
  question,
  onOpenSource,
  onOpenPath,
  onFollowup,
  onApproveProposal,
  onDiscardProposal,
}: {
  message: Message;
  /** This answer is still on its way. */
  writing: boolean;
  question?: string;
  onOpenSource: (directoryItemId: string) => void;
  onOpenPath: (path: string) => void;
  onFollowup: (question: string) => void;
  onApproveProposal: (messageId: string, proposal: ProposalItem) => void;
  onDiscardProposal: (messageId: string, proposalId: string) => void;
}) {
  const symbols = useSymbolArt();
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-brand/10 px-4 py-2.5 text-body leading-snug">
          {message.content}
        </div>
      </div>
    );
  }
  if (message.plan) {
    const p = message.plan;
    return (
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="editorial-eyebrow-brand inline-flex items-center gap-2">
          <GraduationCap className="h-3 w-3" /> Study plan created
        </div>
        <div className="editorial-display mt-2 text-lg" style={{ letterSpacing: "-0.014em" }}>
          {p.title}
        </div>
        <div className="mt-1 flex items-center gap-2 text-xs tabular-nums text-muted-foreground">
          <span>{p.taskCount} sessions</span>
          {p.fromISO && p.toISO && (
            <>
              <span className="opacity-50">·</span>
              <span>
                {p.fromISO} → {p.toISO}
              </span>
            </>
          )}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="brand" onClick={() => onOpenPath(`/directory?item=${p.itemId}`)}>
            <NotebookPen className="mr-1.5 h-3.5 w-3.5" /> Open note
          </Button>
          <Button size="sm" variant="outline" onClick={() => onOpenPath("/study?tab=calendar")}>
            <CalendarDays className="mr-1.5 h-3.5 w-3.5" /> View calendar
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Sparkles className="h-3 w-3" style={{ color: "hsl(var(--brand))" }} /> Answer
        </div>
        <div className="flex items-center gap-3">
          {message.verification && <VerificationBadge verification={message.verification} />}
          {message.content && <GroundingMeter message={message} />}
        </div>
      </div>
      {message.steps && message.steps.length > 0 && (
        <div className="flex flex-col gap-1">
          {message.steps.map((s) => (
            <div key={s.id} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              {s.done ? (
                <Check className="h-3 w-3 shrink-0" style={{ color: "hsl(var(--brand))" }} />
              ) : (
                <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
              )}
              <span className="truncate">{s.label}</span>
            </div>
          ))}
        </div>
      )}
      {message.thinking && <ThinkingPanel text={message.thinking} answering={!!message.content} />}
      {message.notes?.map((note) => (
        <p key={note} className="flex items-start gap-2 text-sm text-muted-foreground">
          <Info aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          {note}
        </p>
      ))}
      <div className="prose-reader prose-answer max-w-none">
        {message.content ? (
          <CitedMarkdown
            citations={(message.sources ?? []).map((s) => ({
              n: s.n,
              href: `/directory?item=${s.directoryItemId}`,
              title: s.title,
            }))}
            onNavigate={onOpenPath}
          >
            {writing && symbols && !isStill() ? looseTail(message.content) : message.content}
          </CitedMarkdown>
        ) : writing && symbols ? (
          <div className="flex flex-col items-center gap-2 text-center">
            <SymbolArt art={{ kind: "thinking", tabs: tabsRead(message) }} className="h-44 max-w-72" />
            <span className="text-muted-foreground">{message.status ?? "Thinking…"}</span>
          </div>
        ) : message.status ? (
          <span className="inline-flex items-center gap-2 text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> {message.status}
          </span>
        ) : (
          <span className="text-muted-foreground">…</span>
        )}
      </div>
      {message.severed && (
        <div className="flex items-center gap-2 rounded-md border border-warning/30 bg-warning/5 px-3 py-2 text-xs text-warning">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span className="flex-1">Connection dropped — this answer may be incomplete.</span>
          {question && (
            <button
              onClick={() => onFollowup(question)}
              className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-xs underline-offset-2 hover:underline"
            >
              <RefreshCw className="h-3 w-3" /> Retry
            </button>
          )}
        </div>
      )}
      {message.proposals && message.proposals.length > 0 && (
        <div className="space-y-2 border-t border-border pt-3">
          <div className="editorial-eyebrow-brand inline-flex items-center gap-2 pb-1">
            <NotebookPen className="h-3 w-3" /> Proposed changes
          </div>
          {message.proposals.map((p) => (
            <ProposalCard
              key={p.id}
              proposal={p}
              onApprove={() => onApproveProposal(message.id, p)}
              onDiscard={() => onDiscardProposal(message.id, p.id)}
            />
          ))}
        </div>
      )}
      {message.usage && message.usage.totalTokens > 0 && (
        <div className="flex items-center gap-1.5 text-2xs tabular-nums text-muted-foreground">
          <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5">
            AI use: {message.usage.totalTokens.toLocaleString()} tokens
          </span>
          <span className="opacity-60">
            ({message.usage.promptTokens.toLocaleString()} in · {message.usage.completionTokens.toLocaleString()} out)
          </span>
        </div>
      )}
      {message.areas && message.areas.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border pt-3 text-sm">
          <span className="text-muted-foreground">From your data</span>
          {message.areas.map((area) => (
            <button
              key={area}
              onClick={() => onOpenPath(AREAS[area].href)}
              className="tap-area font-medium underline decoration-border underline-offset-4 hover:decoration-current"
            >
              {AREAS[area].label}
            </button>
          ))}
        </div>
      )}
      {message.sources && message.sources.length > 0 && (
        <div className="space-y-1 border-t border-border pt-3">
          <div className="editorial-eyebrow-brand inline-flex items-center gap-2 pb-1">
            <Newspaper className="h-3 w-3" /> Sources
          </div>
          {message.sources.map((s) => (
            <SourceRow
              key={s.directoryItemId + s.n}
              badge={<SourceBadge n={s.n} />}
              icon={<KindIcon kind={s.kind} />}
              title={s.title}
              trailing={
                s.via ? (
                  <span
                    className="shrink-0 text-xs text-muted-foreground"
                    title={`Related: ${s.via}`}
                  >
                    Linked
                  </span>
                ) : (
                  <span className="shrink-0 text-2xs tabular-nums text-muted-foreground">
                    {Math.round(s.similarity * 100)}%
                  </span>
                )
              }
              onClick={() => onOpenSource(s.directoryItemId)}
            />
          ))}
        </div>
      )}
      {message.webSources && message.webSources.length > 0 && (
        <div className="space-y-1 border-t border-border pt-3">
          <div className="editorial-eyebrow-brand inline-flex items-center gap-2 pb-1">
            <Globe className="h-3 w-3" /> Web sources
          </div>
          {message.webSources.map((s) => (
            <SourceRow key={s.url} icon={<Globe className="h-3 w-3 shrink-0 text-muted-foreground" />} title={s.title} href={s.url} />
          ))}
        </div>
      )}
      {message.content && <MessageActions message={message} question={question} />}
      {message.followups && message.followups.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {message.followups.map((f) => (
            <button
              key={f}
              onClick={() => onFollowup(f)}
              className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-left text-xs text-foreground/85 transition-colors hover:border-brand/40 hover:bg-accent"
            >
              <CornerDownRight className="h-3 w-3 shrink-0" style={{ color: "hsl(var(--brand))" }} />
              {f}
            </button>
          ))}
        </div>
      )}
    </div>
  );
});

/** Collapsible reasoning panel — streams live, then auto-collapses the first
 *  time the real answer starts arriving (still reopenable by the user). */
function ThinkingPanel({ text, answering }: { text: string; answering: boolean }) {
  const [open, setOpen] = useState(true);
  const autoCollapsed = useRef(false);
  useEffect(() => {
    if (answering && !autoCollapsed.current) {
      autoCollapsed.current = true;
      setOpen(false);
    }
  }, [answering]);
  return (
    <div className="rounded-lg border border-border bg-muted/30">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-1.5 px-3 py-1.5 text-left text-xs font-medium text-muted-foreground"
      >
        <Brain className="h-3 w-3" />
        Thinking
        <ChevronDown className={cn("ml-auto h-3 w-3 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="max-h-64 overflow-y-auto whitespace-pre-wrap px-3 pb-2.5 text-xs leading-relaxed text-muted-foreground">
          {text}
        </div>
      )}
    </div>
  );
}

/** Human summary for a proposed Directory write; `destructive` drives styling. */
function proposalSummary(p: ProposalItem): { title: string; destructive: boolean } {
  switch (p.action) {
    case "create_note":
      return { title: `Create note "${p.title}"`, destructive: false };
    case "append_note":
      return { title: `Add to "${p.itemTitle}"`, destructive: false };
    case "add_task":
      return { title: `Add task to "${p.itemTitle}": ${p.text}`, destructive: false };
    case "move":
      return { title: `Move "${p.itemTitle}" to ${p.folderName}`, destructive: false };
    case "create_folder":
      return { title: `Create folder "${p.name}"`, destructive: false };
    case "autotag":
      return { title: `Tag "${p.itemTitle}"`, destructive: false };
    case "delete":
      return { title: `Delete "${p.itemTitle}"`, destructive: true };
  }
}

/** Approve/Discard card for one agent-proposed Directory write. Nothing was
 *  mutated when the proposal streamed in — Approve is what actually calls
 *  /api/agent/apply; Discard just dismisses it. */
function ProposalCard({
  proposal,
  onApprove,
  onDiscard,
}: {
  proposal: ProposalItem;
  onApprove: () => void;
  onDiscard: () => void;
}) {
  const { title, destructive } = proposalSummary(proposal);

  if (proposal.status === "applied") {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs text-muted-foreground">
        <Check className="h-3.5 w-3.5 shrink-0" style={{ color: "hsl(var(--brand))" }} />
        {title} — applied
      </div>
    );
  }
  if (proposal.status === "discarded") {
    return (
      <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs text-muted-foreground opacity-60">
        {title} — discarded
      </div>
    );
  }
  return (
    <div
      className={cn(
        "rounded-lg border p-3",
        destructive ? "border-destructive/40 bg-destructive/5" : "border-border bg-card",
      )}
    >
      <p className="text-sm">{title}</p>
      {proposal.status === "error" && (
        <p className="mt-1 text-xs text-destructive">{proposal.error ?? "Couldn't apply that change"}</p>
      )}
      <div className="mt-2 flex gap-2">
        <Button
          size="sm"
          variant={destructive ? "destructive" : "brand"}
          onClick={onApprove}
          disabled={proposal.status === "applying"}
        >
          {proposal.status === "applying" ? (
            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
          ) : (
            <Check className="mr-1.5 h-3.5 w-3.5" />
          )}
          Approve
        </Button>
        <Button size="sm" variant="outline" onClick={onDiscard} disabled={proposal.status === "applying"}>
          <X className="mr-1.5 h-3.5 w-3.5" /> Discard
        </Button>
      </div>
    </div>
  );
}

function KindIcon({ kind }: { kind: Source["kind"] }) {
  const cls = "h-3 w-3 shrink-0 text-muted-foreground";
  if (kind === "saved_article") return <Newspaper className={cls} />;
  if (kind === "uploaded_document") return <FileText className={cls} />;
  return <NotebookPen className={cls} />;
}
