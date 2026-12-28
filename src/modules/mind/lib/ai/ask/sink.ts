import type { AskSourceRef, AskWebSource } from "@/modules/mind/db/schema";
import type { Found } from "@/modules/mind/lib/ai/retrieval/passages";

/** How much of an item is kept with an answer, to show what it went by. */
const PASSAGE_CHARS = 1500;

/**
 * Everything an answer was given to read, each with the number it can be cited
 * by. Their library and the web share one count, so [3] is one thing only.
 */
export function createSink() {
  const items = new Map<string, AskSourceRef>();
  const pages = new Map<string, AskWebSource & { n: number }>();
  const next = () => items.size + pages.size + 1;
  return {
    item(f: Found & { via?: string }): number {
      const had = items.get(f.itemId);
      const passage = f.text.slice(0, PASSAGE_CHARS);
      if (had) {
        // Looked up again for something else: what it said then counts too.
        if (!had.passage?.includes(passage)) had.passage = `${had.passage ?? ""}\n[…]\n${passage}`.slice(-2 * PASSAGE_CHARS);
        return had.n;
      }
      const n = next();
      items.set(f.itemId, { n, directoryItemId: f.itemId, title: f.title, kind: f.kind, similarity: Math.round(f.score * 100) / 100, passage, ...(f.via ? { via: f.via } : {}) });
      return n;
    },
    page(p: AskWebSource): number {
      const had = pages.get(p.url);
      if (had) return had.n;
      const n = next();
      pages.set(p.url, { title: p.title, url: p.url, n });
      return n;
    },
    /** An item by the number the model knows it by. */
    find: (n: number) => [...items.values()].find((i) => i.n === n),
    items: () => [...items.values()],
    pages: () => [...pages.values()],
  };
}
export type Sink = ReturnType<typeof createSink>;
