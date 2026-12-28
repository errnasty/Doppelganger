"use client";

import { useEffect, useRef } from "react";
import { ChevronDown, ExternalLink, FileText, Globe, Newspaper, NotebookPen } from "lucide-react";
import { Collapse } from "@/components/collapse";
import { Button } from "@/components/ui/button";
import { SourceBadge, SourceRow } from "@/components/ui/source-list";
import { isStill } from "@/lib/ui/motion";
import { cn } from "@/lib/utils";
import type { AskSourceRef, AskWebSource } from "@/modules/mind/db/schema";
import { claimsOf, plain, quote } from "@/modules/mind/lib/ai/ask/quote";

export function KindIcon({ kind }: { kind: AskSourceRef["kind"] }) {
  const cls = "h-3 w-3 shrink-0 text-muted-foreground";
  if (kind === "saved_article") return <Newspaper aria-hidden className={cls} />;
  if (kind === "uploaded_document") return <FileText aria-hidden className={cls} />;
  return <NotebookPen aria-hidden className={cls} />;
}

/** What an answer rests on. A source opens to the lines it went by, so an answer can be checked without leaving it. */
export function Sources({
  answer,
  sources,
  pages,
  open,
  onToggle,
  onOpen,
}: {
  answer: string;
  sources: AskSourceRef[];
  pages: AskWebSource[];
  /** The number of the source that's open. */
  open: number | null;
  onToggle: (n: number) => void;
  /** Goes to the item, at these lines when they're known. */
  onOpen: (itemId: string, lines?: string) => void;
}) {
  if (!sources.length && !pages.length) return null;
  return (
    <section aria-label="Sources" className="border-t border-border pt-3">
      <h3 className="pb-1 text-sm font-medium">Sources</h3>
      <ul>
        {sources.map((s) => (
          <li key={s.directoryItemId}>
            <Source source={s} claim={claimsOf(answer, s.n)} open={open === s.n} onToggle={() => onToggle(s.n)} onOpen={onOpen} />
          </li>
        ))}
        {pages.map((p) => (
          <li key={p.url}>
            <SourceRow
              badge={p.n ? <SourceBadge n={p.n} /> : undefined}
              icon={<Globe aria-hidden className="h-3 w-3 shrink-0 text-muted-foreground" />}
              title={p.title}
              subtitle={hostOf(p.url)}
              href={p.url}
              trailing={<ExternalLink aria-hidden className="h-3 w-3 shrink-0 text-muted-foreground" />}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return undefined;
  }
}

function Source({
  source,
  claim,
  open,
  onToggle,
  onOpen,
}: {
  source: AskSourceRef;
  claim: string;
  open: boolean;
  onToggle: () => void;
  onOpen: (itemId: string, lines?: string) => void;
}) {
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) row.current?.scrollIntoView({ block: "nearest", behavior: isStill() ? "instant" : "smooth" });
  }, [open]);
  const id = `source-${source.directoryItemId}-${source.n}`;

  // Answers from before passages were kept go straight to the item.
  if (!source.passage) {
    return <SourceRow badge={<SourceBadge n={source.n} />} icon={<KindIcon kind={source.kind} />} title={source.title} onClick={() => onOpen(source.directoryItemId)} />;
  }
  const { before, lines, after } = quote(source.passage, claim);
  return (
    <div ref={row} className="scroll-mb-4">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
        className="group flex w-full items-center gap-2 rounded-md p-2 text-left text-xs transition-colors hover:bg-accent/50"
      >
        <SourceBadge n={source.n} />
        <KindIcon kind={source.kind} />
        <span className="min-w-0 flex-1 truncate group-hover:underline">{source.title}</span>
        {source.via && <span className="shrink-0 text-muted-foreground">Linked</span>}
        <ChevronDown aria-hidden className={cn("h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      <div id={id}>
        <Collapse open={open}>
          <div className="mb-3 ml-3 rounded-lg bg-muted px-4 py-3">
            <blockquote className="max-h-72 overflow-y-auto whitespace-pre-line text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
              {plain(before)}
              <mark className="rounded-sm bg-brand/15 text-foreground">{plain(lines)}</mark>
              {plain(after)}
            </blockquote>
            {source.via && <p className="mt-2 text-xs text-muted-foreground">Found through your own links: {source.via}.</p>}
            <Button size="sm" variant="outline" className="mt-3" onClick={() => onOpen(source.directoryItemId, lines)}>
              {source.kind === "user_note" ? "Open the note here" : source.kind === "saved_article" ? "Open the article here" : "Open the document here"}
            </Button>
          </div>
        </Collapse>
      </div>
    </div>
  );
}
