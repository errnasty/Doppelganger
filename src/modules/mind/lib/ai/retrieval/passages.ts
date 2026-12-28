import { chunkText } from "@/modules/mind/lib/documents/chunker";

export type LibraryKind = "saved_article" | "uploaded_document" | "user_note";

/** A few paragraphs of one item: what is searched, judged and shown to the model. */
export type Passage = {
  itemId: string;
  title: string;
  kind: LibraryKind;
  text: string;
  /** Where it comes in its item, so that passages can be put back in order. */
  at: number;
  /** How close its meaning is to the question, when both have a vector. */
  cosine: number | null;
};
export type Judged = Passage & { score: number };

const PASSAGE_CHARS = 1200;
const OVERLAP_CHARS = 150;

export const splitPassages = (text: string): string[] =>
  chunkText(text, { chunkSize: PASSAGE_CHARS, overlap: OVERLAP_CHARS }).map((c) => c.text);

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " ", "#39": "'", apos: "'" };
/** An article is kept as its page's HTML. Paragraphs stay apart, so that it can be split between them. */
export const readable = (html: string): string =>
  html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/<\/(?:p|div|h[1-6]|li|blockquote|figure|tr|pre)>|<br\s*\/?>/gi, "\n\n")
    // The last one may be cut off in the middle.
    .replace(/<[a-z/!][^>]*(?:>|$)/gi, "")
    .replace(/&(amp|lt|gt|quot|nbsp|#39|apos);/g, (_, name: string) => ENTITIES[name])
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*\n\s*/g, "\n\n")
    .trim();

const words = (text: string) => new Set(text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);

/** The passages that share the most words with the question, in their own order. The first is kept: it says what the item is. */
export function likeliest(texts: string[], question: string, most: number): { text: string; at: number }[] {
  const wanted = words(question);
  return texts
    .map((text, at) => ({ text, at, shared: at === 0 ? Infinity : [...words(text)].filter((w) => wanted.has(w)).length }))
    .sort((a, b) => b.shared - a.shared || a.at - b.at)
    .slice(0, most)
    .sort((a, b) => a.at - b.at)
    .map(({ text, at }) => ({ text, at }));
}

/**
 * Reciprocal rank fusion (Cormack, Clarke and Büttcher, 2009): 1 / (60 + rank),
 * added up over the lists. A search by meaning and one by words give scores that
 * can't be compared, but their orders can.
 */
export function fuse(lists: string[][]): string[] {
  const score = new Map<string, number>();
  for (const list of lists) list.forEach((key, rank) => score.set(key, (score.get(key) ?? 0) + 1 / (61 + rank)));
  return [...score].sort((a, b) => b[1] - a[1]).map(([key]) => key);
}

/** At or above, a passage answers the question. Below the other, it doesn't. In between, a model is asked. */
export const SURE = 0.7;
export const NOT = 0.35;
/** A drop this large between two neighbours, after a sure one, is where the useful ones end. */
const CLIFF = 0.2;

/**
 * Three answers rather than one cut-off, as in Corrective RAG (Yan and others,
 * 2024), and as many passages as the scores say rather than a fixed number, as
 * in Adaptive-k (2025).
 */
export function sort(judged: Judged[]): { sure: Judged[]; unsure: Judged[] } {
  const best = [...judged].sort((a, b) => b.score - a.score);
  const sure = best.filter((p) => p.score >= SURE);
  const unsure: Judged[] = [];
  let last = sure.at(-1)?.score;
  for (const p of best.slice(sure.length)) {
    if (p.score < NOT || (last !== undefined && last - p.score >= CLIFF)) break;
    unsure.push(p);
    if (last !== undefined) last = p.score;
  }
  return { sure, unsure };
}

export type Found = { itemId: string; title: string; kind: LibraryKind; score: number; text: string };

/** One entry for each item, the best first, with its passages in the order they are written. */
export function byItem(passages: Judged[]): Found[] {
  const items = new Map<string, Judged[]>();
  for (const p of passages) items.set(p.itemId, [...(items.get(p.itemId) ?? []), p]);
  return [...items.values()]
    .map((own) => ({
      itemId: own[0].itemId,
      title: own[0].title,
      kind: own[0].kind,
      score: Math.max(...own.map((p) => p.score)),
      text: own.sort((a, b) => a.at - b.at).map((p) => p.text).join("\n[…]\n"),
    }))
    .sort((a, b) => b.score - a.score);
}
