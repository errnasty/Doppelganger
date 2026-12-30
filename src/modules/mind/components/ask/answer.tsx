"use client";

import { linkPictures } from "@/lib/ui/link-pictures";
import dynamic from "next/dynamic";
import Link from "next/link";
import { memo, useId, useState } from "react";
import { AlertTriangle, BookmarkPlus, Brain, Check, Copy, CornerDownRight, Info, RefreshCw, Sparkles, ThumbsDown, ThumbsUp } from "lucide-react";
import { SymbolArt, useSymbolArt } from "@/components/symbols/symbol-art";
import { looseTail } from "@/components/symbols/field";
import { CitedMarkdown } from "@/components/ui/cited-markdown";
import { Spinner } from "@/components/ui/spinner";
import { AREAS } from "@/lib/about/areas";
import { usd } from "@/lib/ai/dollars";
import { toast } from "@/lib/toast";
import { isStill } from "@/lib/ui/motion";
import { cn } from "@/lib/utils";
import { voteOnAnswer } from "@/modules/mind/actions/ask-threads";
import { createNoteAction } from "@/modules/mind/actions/directory";
import { createFlashcardAction } from "@/modules/mind/actions/review";
import type { KeptOffer } from "@/modules/mind/lib/ai/ask/offers";
import { VOTE_REASONS, type Vote, type VoteReason } from "@/modules/mind/lib/ai/ask/vote";
import { answerToMarkdown, unsourced, type Message } from "./message";
import { OfferCard } from "./offer-card";
import { afterSaving } from "./save-message";
import { Sources } from "./sources";

/** Only an answer with a chart needs what draws one. */
const AnswerChart = dynamic(() => import("./answer-chart"), { loading: () => <div className="h-60 rounded-lg border border-border" /> });

const ACTION_BTN =
  "inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground";

/** Whether it helped. "Not helpful" asks what was wrong, and both are kept with the answer. */
function Rating({ message }: { message: Message }) {
  const [said, setSaid] = useState({ vote: message.vote ?? null, reason: message.voteReason ?? null });
  const [asking, setAsking] = useState(false);

  async function rate(vote: Vote | null, reason: VoteReason | null = null) {
    const before = said;
    setSaid({ vote, reason });
    setAsking(vote === "down" && !reason);
    try {
      // It may still be on its way to being saved itself.
      await afterSaving();
      const res = await voteOnAnswer({ messageId: message.id, vote, reason });
      if (res.ok) {
        if (reason) toast.success("Thanks, that’s noted");
        return;
      }
      toast.error(res.error);
    } catch (err) {
      toast.failure(err, "Couldn't save that");
    }
    setSaid(before);
    setAsking(false);
  }

  return (
    <>
      <div className="ml-auto flex items-center gap-0.5">
        <button
          onClick={() => rate(said.vote === "up" ? null : "up")}
          aria-label="Helpful"
          title="Helpful"
          aria-pressed={said.vote === "up"}
          className={cn(ACTION_BTN, "tap-area", said.vote === "up" && "text-brand")}
        >
          <ThumbsUp className="h-3 w-3" />
        </button>
        <button
          onClick={() => rate(said.vote === "down" ? null : "down")}
          aria-label="Not helpful"
          title="Not helpful"
          aria-pressed={said.vote === "down"}
          className={cn(ACTION_BTN, "tap-area", said.vote === "down" && "text-destructive")}
        >
          <ThumbsDown className="h-3 w-3" />
        </button>
      </div>
      {asking && (
        <div role="group" aria-label="What was wrong?" className="flex basis-full flex-wrap items-center gap-1.5 pt-1 motion-safe:animate-appear">
          <span className="text-xs text-muted-foreground">What was wrong?</span>
          {Object.entries(VOTE_REASONS).map(([id, label]) => (
            <button key={id} onClick={() => rate("down", id as VoteReason)} className={cn(ACTION_BTN, "tap-area border border-border")}>
              {label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

/** Per-message action row: copy, save as note, save as flashcard, feedback. */
function MessageActions({ message, question }: { message: Message; question?: string }) {
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [carding, setCarding] = useState(false);
  const [carded, setCarded] = useState(false);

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
      const res = await createNoteAction({ title, content: linkPictures(answerToMarkdown(message)) });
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
        {saving ? <Spinner className="h-3 w-3" /> : saved ? <Check className="h-3 w-3" /> : <BookmarkPlus className="h-3 w-3" />}
        {saved ? "Saved" : "Save as note"}
      </button>
      {question && (
        <button
          onClick={saveAsCard}
          disabled={carding || carded}
          title="Turn this Q&A into a flashcard (your question = the front)"
          className={ACTION_BTN}
        >
          {carding ? <Spinner className="h-3 w-3" /> : carded ? <Check className="h-3 w-3" /> : <Brain className="h-3 w-3" />}
          {carded ? "Card added" : "Make flashcard"}
        </button>
      )}
      <Rating message={message} />
    </div>
  );
}

export const MessageBubble = memo(function MessageBubble({
  message,
  writing,
  showUse,
  question,
  onOpenSource,
  onOpenPath,
  onFollowup,
  onAccept,
  onDecline,
}: {
  message: Message;
  /** This answer is still on its way. */
  writing: boolean;
  /** What it took, for whoever pays. */
  showUse: boolean;
  question?: string;
  onOpenSource: (itemId: string, lines?: string) => void;
  onOpenPath: (path: string) => void;
  onFollowup: (question: string) => void;
  onAccept: (messageId: string, offer: KeptOffer) => Promise<string | null>;
  onDecline: (messageId: string, offer: KeptOffer) => void;
}) {
  const symbols = useSymbolArt();
  const [open, setOpen] = useState<number | null>(null);
  const offersId = useId();
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-brand/10 px-4 py-2.5 text-body leading-snug">{message.content}</div>
      </div>
    );
  }
  const { content, sources = [], webSources = [], areas = [], notes = [], offers = [], charts = [], doubts = [], followups = [], usage } = message;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Sparkles aria-hidden className="h-3 w-3 text-brand" /> Answer
        </div>
        {content && !writing && unsourced(message) && <span className="text-xs text-muted-foreground">General knowledge</span>}
      </div>
      {notes.map((note) => (
        <p key={note} className="flex items-start gap-2 text-sm text-muted-foreground">
          <Info aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          {note}
        </p>
      ))}
      <div className="prose-reader prose-answer max-w-none">
        {content ? (
          <CitedMarkdown
            citations={[
              ...sources.map((s) => ({ n: s.n, href: `/directory?item=${s.directoryItemId}`, title: s.title })),
              ...webSources.flatMap((p) => (p.n ? [{ n: p.n, href: p.url, title: p.title, external: true }] : [])),
            ]}
            onNavigate={onOpenPath}
            onInspect={(c) => {
              const source = sources.find((s) => s.n === c.n);
              if (source?.passage) setOpen(c.n);
              else if (source) onOpenSource(source.directoryItemId);
            }}
          >
            {writing && symbols && !isStill() ? looseTail(content) : content}
          </CitedMarkdown>
        ) : writing && symbols ? (
          <div className="flex flex-col items-center gap-2 text-center">
            <SymbolArt art={{ kind: "thinking", tabs: message.reading?.length ? message.reading : ["ask"] }} className="h-44 max-w-72" />
            <span className="text-muted-foreground">{message.status ?? "Thinking…"}</span>
          </div>
        ) : message.status ? (
          <span className="inline-flex items-center gap-2 text-muted-foreground">
            <Spinner className="h-3.5 w-3.5" /> {message.status}
          </span>
        ) : (
          <span className="text-muted-foreground">…</span>
        )}
      </div>
      {doubts.length > 0 && (
        <div className="flex items-start gap-2 rounded-md bg-muted px-3 py-2.5 text-sm">
          <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <div>
            <p className="font-medium">Check this against its sources</p>
            {doubts.map((d) => (
              <p key={d} className="mt-0.5 text-muted-foreground">
                {d}
              </p>
            ))}
          </div>
        </div>
      )}
      {message.severed && (
        <div className="flex items-center gap-2 rounded-md border border-warning/30 bg-warning/5 px-3 py-2 text-xs text-warning">
          <AlertTriangle aria-hidden className="h-3.5 w-3.5 shrink-0" />
          <span className="flex-1">The connection dropped, so this answer may be incomplete.</span>
          {question && (
            <button onClick={() => onFollowup(question)} className="tap-area inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-xs underline-offset-2 hover:underline">
              <RefreshCw aria-hidden className="h-3 w-3" /> Try again
            </button>
          )}
        </div>
      )}
      {charts.map((chart) => (
        <AnswerChart key={chart.id} chart={chart} />
      ))}
      {offers.length > 0 && (
        <section aria-labelledby={offersId} className="space-y-2">
          <h3 id={offersId} className="sr-only">
            What it can do for you
          </h3>
          {offers.map((o) => (
            <OfferCard key={o.id} offer={o} ready={!writing} onAccept={() => onAccept(message.id, o)} onDecline={() => onDecline(message.id, o)} />
          ))}
        </section>
      )}
      {areas.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border pt-3 text-sm">
          <span className="text-muted-foreground">From your data</span>
          {areas.map((area) => (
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
      {!writing && (
        <Sources answer={content} sources={sources} pages={webSources} open={open} onToggle={(n) => setOpen((was) => (was === n ? null : n))} onOpen={onOpenSource} />
      )}
      {showUse && usage && usage.totalTokens > 0 && (
        <p className="text-2xs tabular-nums text-muted-foreground">
          {usage.cost ? (
            <Link href="/settings?section=assistant&setting=cost" className="tap-area underline decoration-border underline-offset-4 hover:decoration-current">
              Cost {usd(usage.cost)}
            </Link>
          ) : (
            "AI use"
          )}
          : {usage.totalTokens.toLocaleString()} tokens ({usage.promptTokens.toLocaleString()} in, {usage.completionTokens.toLocaleString()} out)
        </p>
      )}
      {content && !writing && <MessageActions message={message} question={question} />}
      {followups.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {followups.map((f) => (
            <button
              key={f}
              onClick={() => onFollowup(f)}
              className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-left text-xs text-foreground/85 transition-colors hover:border-brand/40 hover:bg-accent"
            >
              <CornerDownRight aria-hidden className="h-3 w-3 shrink-0 text-brand" />
              {f}
            </button>
          ))}
        </div>
      )}
    </div>
  );
});
