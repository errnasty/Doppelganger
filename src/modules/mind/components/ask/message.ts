import type { Area } from "@/lib/about/areas";
import type { ThreadMessage } from "@/modules/mind/actions/ask-threads";
import type { AskSourceRef, AskUsage, AskWebSource } from "@/modules/mind/db/schema";
import type { AnswerChart } from "@/modules/mind/lib/ai/ask/charts";
import { withOffers, type KeptOffer, type Offer } from "@/modules/mind/lib/ai/ask/offers";
import type { Vote, VoteReason } from "@/modules/mind/lib/ai/ask/vote";
import { citedNumbers, onlyCited } from "@/modules/mind/lib/ai/cited";
import {
  AREAS_SENTINEL,
  CHART_SENTINEL,
  NOTE_SENTINEL,
  OFFER_SENTINEL,
  PAGES_SENTINEL,
  RAGSOURCES_SENTINEL,
  STATUS_SENTINEL,
  USAGE_SENTINEL,
  decodeFramePayload,
  displayText,
  extractFrames,
} from "@/modules/mind/lib/ai/stream-markers";

/** The tabs whose colours the logo takes on while Ask works. */
export type Tab = "body" | "mind" | "money" | "ask";

export type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: AskSourceRef[];
  webSources?: AskWebSource[];
  /** Which of the person's own figures the answer looked at. */
  areas?: Area[];
  /** How it was answered, when that differs from what was asked for. */
  notes?: string[];
  offers?: KeptOffer[];
  charts?: AnswerChart[];
  usage?: AskUsage;
  followups?: string[];
  vote?: Vote;
  voteReason?: VoteReason;
  /** What it says that its sources don't, when that was found. */
  doubts?: string[];
  /** What it's doing right now, and the tabs it's looking in. */
  status?: string;
  reading?: Tab[];
  /** The connection dropped mid-stream, so it may be incomplete. */
  severed?: boolean;
};

/** A persisted message as it's shown. */
export function hydrate(m: ThreadMessage): Message {
  return {
    id: m.id,
    role: m.role,
    content: m.content,
    // Older answers were saved with everything that had been looked at.
    sources: onlyCited(m.content, m.sources),
    webSources: m.webSources,
    areas: m.areas,
    notes: m.notes,
    offers: m.offers,
    charts: m.charts,
    usage: m.usage ?? undefined,
    vote: m.vote ?? undefined,
    voteReason: m.voteReason ?? undefined,
  };
}

/** What the model is told of the conversation so far. */
export const historyOf = (messages: Message[]) => messages.map((m) => ({ role: m.role, content: withOffers(m.content, m.offers) }));

/**
 * An answer as far as it has arrived: its text, and what came with it. Safe to
 * call over and over on the same growing text (lib/ai/stream-markers).
 */
export function readAnswer(raw: string): Omit<Message, "id" | "role"> {
  let rest = raw;
  const take = <T,>(sentinel: string): T[] => {
    const found = extractFrames(rest, sentinel);
    rest = found.rest;
    return found.payloads.flatMap((p) => {
      try {
        return [decodeFramePayload<T>(p)];
      } catch {
        return [];
      }
    });
  };
  const now = take<{ label: string; reading: Tab[] }>(STATUS_SENTINEL).at(-1);
  // Each of these is sent whole again when it grows.
  const sources = take<AskSourceRef[]>(RAGSOURCES_SENTINEL).at(-1) ?? [];
  const pages = take<AskWebSource[]>(PAGES_SENTINEL).at(-1) ?? [];
  const areas = take<Area[]>(AREAS_SENTINEL).at(-1) ?? [];
  const notes = take<string>(NOTE_SENTINEL);
  const offers = take<Offer>(OFFER_SENTINEL);
  const charts = take<AnswerChart>(CHART_SENTINEL);
  const content = displayText(rest);
  let usage: AskUsage | undefined;
  const at = rest.indexOf(USAGE_SENTINEL);
  if (at >= 0) {
    try {
      usage = JSON.parse(rest.slice(at + USAGE_SENTINEL.length)) as AskUsage;
    } catch {
      // Still arriving.
    }
  }
  const cited = citedNumbers(content);
  const citedPages = pages.filter((p) => cited.has(p.n!));
  return {
    content,
    sources: onlyCited(content, sources),
    // A model that searched and forgot its numbers still owes the reader where it looked.
    webSources: citedPages.length ? citedPages : pages,
    areas,
    notes,
    offers,
    charts,
    usage,
    status: now?.label || undefined,
    reading: now?.reading,
  };
}

/** An answer with its sources under it, for a note or the clipboard. */
export function answerToMarkdown({ content, sources = [], webSources = [] }: Message): string {
  const foot = [
    ...sources.map((s) => `[${s.n}] ${s.title}`),
    ...webSources.map((s) => (s.n ? `[${s.n}] ${s.title} — ${s.url}` : `- ${s.title} — ${s.url}`)),
  ];
  return foot.length ? `${content}\n\n## Sources\n${foot.join("\n")}` : content;
}

/** Rests on nothing of theirs, or on the web. */
export const unsourced = (m: Message) => ![m.sources, m.webSources, m.areas, m.offers, m.charts].some((all) => all?.length);
