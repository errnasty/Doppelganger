import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { directoryFolders, directoryItems } from "@/modules/mind/db/schema";
import { findPieces } from "./retrieval/library";
import type { LibraryKind } from "./retrieval/passages";

/**
 * A lightweight, content-free map of the user's Directory — folder hierarchy
 * plus item titles/ids/kinds. Injected into the Ask system prompt so the model
 * can act as a semantic router (see where things live before/instead of a
 * broad vector search). Titles + ids only — NO full text — keeps it cheap.
 */
// Per-user 60s cache. The structural map changes rarely relative to how often
// it's rebuilt (every Ask question), so this skips 2 queries + the tree walk
// on back-to-back questions.
const mapCache = new Map<string, { at: number; text: string }>();
const MAP_TTL_MS = 60_000;

export async function buildDirectoryMap(userId: string, maxItems = 300): Promise<string> {
  const cached = mapCache.get(userId);
  if (cached && Date.now() - cached.at < MAP_TTL_MS) return cached.text;
  const text = await buildDirectoryMapUncached(userId, maxItems);
  mapCache.set(userId, { at: Date.now(), text });
  return text;
}

async function buildDirectoryMapUncached(userId: string, maxItems: number): Promise<string> {
  let folders: { id: string; name: string; parentId: string | null }[] = [];
  let items: { id: string; title: string; kind: string; folderId: string | null }[] = [];
  try {
    [folders, items] = await Promise.all([
      db
        .select({ id: directoryFolders.id, name: directoryFolders.name, parentId: directoryFolders.parentId })
        .from(directoryFolders)
        .where(eq(directoryFolders.userId, userId))
        .orderBy(asc(directoryFolders.name)),
      db
        .select({
          id: directoryItems.id,
          title: directoryItems.title,
          kind: directoryItems.kind,
          folderId: directoryItems.folderId,
        })
        .from(directoryItems)
        .where(eq(directoryItems.userId, userId))
        .orderBy(asc(directoryItems.title))
        .limit(maxItems),
    ]);
  } catch {
    return "(Directory map unavailable.)";
  }

  if (folders.length === 0 && items.length === 0) {
    return "(Your Directory is empty.)";
  }

  const childrenOf = new Map<string | null, { id: string; name: string }[]>();
  for (const f of folders) {
    const key = f.parentId ?? null;
    (childrenOf.get(key) ?? childrenOf.set(key, []).get(key)!).push({ id: f.id, name: f.name });
  }
  const itemsByFolder = new Map<string | null, { title: string; kind: string }[]>();
  for (const it of items) {
    const key = it.folderId ?? null;
    (itemsByFolder.get(key) ?? itemsByFolder.set(key, []).get(key)!).push({
      title: it.title,
      kind: it.kind,
    });
  }

  const lines: string[] = [];
  const kindTag = (k: string) =>
    k === "user_note" ? "note" : k === "saved_article" ? "article" : "doc";

  function walk(folderId: string | null, depth: number) {
    const indent = "  ".repeat(depth);
    for (const child of childrenOf.get(folderId) ?? []) {
      lines.push(`${indent}📁 ${child.name}`);
      walk(child.id, depth + 1);
    }
    for (const it of itemsByFolder.get(folderId) ?? []) {
      lines.push(`${indent}- [${kindTag(it.kind)}] ${it.title}`);
    }
  }

  // Root-level folders + items first, then the "Unsorted" tray (folderId null
  // items are already covered by walk(null), so render them under a heading).
  const rootItems = itemsByFolder.get(null) ?? [];
  const rootFolders = childrenOf.get(null) ?? [];
  for (const child of rootFolders) {
    lines.push(`📁 ${child.name}`);
    walk(child.id, 1);
  }
  if (rootItems.length > 0) {
    lines.push("📂 Unsorted");
    for (const it of rootItems) lines.push(`  - [${kindTag(it.kind)}] ${it.title}`);
  }

  return lines.join("\n");
}

export type RagSource = {
  directoryItemId: string;
  title: string;
  kind: LibraryKind;
  snippet: string;
  /** How close in meaning, from 0 to 1. 0 for an item found by its words that has no vector yet. */
  similarity: number;
};

/** Below this, two texts have little to do with each other. */
export const RELEVANCE_FLOOR = 0.35;

/**
 * The items closest to a text, the nearest first: for lists of related things.
 * Being closest doesn't make one relevant, so an answer uses searchLibrary.
 */
export async function retrieveFromDirectory(userId: string, query: string, limit = 8, floor = 0): Promise<RagSource[]> {
  const { pieces } = await findPieces(userId, [query]);
  const items = new Map<string, RagSource>();
  for (const p of pieces) {
    const similarity = p.cosine ?? 0;
    if (similarity < floor || similarity <= (items.get(p.itemId)?.similarity ?? -1)) continue;
    items.set(p.itemId, { directoryItemId: p.itemId, title: p.title, kind: p.kind, snippet: p.text.slice(0, 400).trim(), similarity });
  }
  return [...items.values()].sort((a, b) => b.similarity - a.similarity).slice(0, limit);
}

export async function libraryIsEmpty(userId: string): Promise<boolean> {
  const [one] = await db.select({ id: directoryItems.id }).from(directoryItems).where(eq(directoryItems.userId, userId)).limit(1);
  return !one;
}

export type ItemContent = {
  directoryItemId: string;
  title: string;
  kind: "saved_article" | "uploaded_document" | "user_note";
  path: string; // folder breadcrumb, "Unsorted" if none
  content: string; // full (clamped) text for the model to read
};

const MAX_DOC_CHARS = 6000; // per-document budget so a few big files don't blow the prompt

// How many chunks the aggregate below bothers to read.
//
// It concatenates chunks in order and then throws away everything past
// MAX_DOC_CHARS. A long document
// runs to hundreds of chunks, so the query would assemble megabytes to keep 6KB —
// on every Ask that touched one. Chunks target 4000 characters, so thirty of
// them is many times the budget and the result is the same string; the limit
// only stops the database doing work whose output is discarded.
const DOC_TEXT_CHUNK_LIMIT = 30;

/**
 * Fetch the ACTUAL text for matched items (not just the 400-char snippet from
 * retrieval). Notes use their own content; documents concatenate their chunks
 * (or fall back to documents.full_text); articles use full_text/excerpt. Also
 * resolves each item's folder path for the <document path="…"> attribute.
 *
 * This is the step that was missing — retrieval found the right items but the
 * model only ever saw previews, so it "couldn't read the contents".
 */
export async function fetchItemContents(
  userId: string,
  itemIds: string[],
): Promise<ItemContent[]> {
  if (itemIds.length === 0) return [];

  type Row = {
    id: string;
    title: string;
    kind: ItemContent["kind"];
    folder_id: string | null;
    note_content: string | null;
    doc_text: string | null;
    article_text: string | null;
  };

  // Cap every text field to MAX_DOC_CHARS IN SQL (left(...)) so a multi-MB
  // document/article isn't shipped to Node only to be sliced down here. The
  // model never sees more than this anyway.
  const rows = (await db.execute(sql`
    select
      di.id,
      di.title,
      di.kind,
      di.folder_id,
      left(di.content, ${MAX_DOC_CHARS}) as note_content,
      left(coalesce(
        (select string_agg(c.content, E'\n\n' order by c.chunk_index)
         from document_chunks c
         where c.document_id = di.document_id
           and c.chunk_index < ${DOC_TEXT_CHUNK_LIMIT}),
        d.full_text
      ), ${MAX_DOC_CHARS}) as doc_text,
      left(coalesce(a.full_text, a.excerpt), ${MAX_DOC_CHARS}) as article_text
    from directory_items di
    left join documents d on d.id = di.document_id
    left join articles a on a.id = di.article_id
    where di.user_id = ${userId}
      and di.id in ${itemIds}
  `)) as unknown as Row[];

  // Folder path resolution (cheap; folders are few).
  const folders = (await db
    .select({ id: directoryFolders.id, name: directoryFolders.name, parentId: directoryFolders.parentId })
    .from(directoryFolders)
    .where(eq(directoryFolders.userId, userId))) as {
    id: string;
    name: string;
    parentId: string | null;
  }[];
  const folderById = new Map(folders.map((f) => [f.id, f]));
  function pathFor(folderId: string | null): string {
    if (!folderId) return "Unsorted";
    const parts: string[] = [];
    let cur = folderById.get(folderId);
    let guard = 0;
    while (cur && guard < 16) {
      parts.unshift(cur.name);
      cur = cur.parentId ? folderById.get(cur.parentId) : undefined;
      guard += 1;
    }
    return parts.join(" / ") || "Unsorted";
  }

  return rows.map((r) => {
    const raw =
      r.kind === "user_note"
        ? r.note_content
        : r.kind === "uploaded_document"
          ? r.doc_text
          : r.article_text;
    return {
      directoryItemId: r.id,
      title: r.title,
      kind: r.kind,
      path: pathFor(r.folder_id),
      content: (raw ?? "").slice(0, MAX_DOC_CHARS).trim(),
    };
  });
}

// Words too generic to anchor a structural match on.
const STRUCT_STOPWORDS = new Set([
  "the", "a", "an", "my", "me", "i", "in", "on", "of", "to", "for", "and", "or",
  "about", "more", "depth", "in-depth", "help", "learn", "teach", "explain",
  "summarise", "summarize", "summary", "note", "notes", "document", "documents",
  "doc", "docs", "file", "files", "folder", "folders", "everything", "all",
  "show", "tell", "give", "what", "is", "are", "this", "that", "from", "with",
]);

function structTokens(text: string): string[] {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .split(/[^a-z0-9]+/i)
        .filter((t) => t.length >= 3 && !STRUCT_STOPWORDS.has(t)),
    ),
  );
}

// Two tokens "match" if equal or one is a prefix of the other (≥4 chars),
// so "info" ↔ "information", "geopol" ↔ "geopolitics".
function tokenMatch(a: string, b: string): boolean {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.length >= 4 && long.startsWith(short);
}

/** Fraction of `nameTokens` that have a match somewhere in `queryTokens`. */
function coverage(nameTokens: string[], queryTokens: string[]): number {
  if (nameTokens.length === 0) return 0;
  let hit = 0;
  for (const n of nameTokens) if (queryTokens.some((q) => tokenMatch(n, q))) hit += 1;
  return hit / nameTokens.length;
}

/**
 * Structural retrieval — robust to phrasing/abbreviations.
 *
 * "Help me learn my Information Ops notes" must surface the "Info Ops Notes"
 * item even though vector search ranks unrelated articles higher and the folder
 * is named differently. We fuzzy-match the query's significant tokens against
 * BOTH folder names and item titles (prefix-aware, stopwords dropped), then
 * return the matching items' ids (folder matches include descendant folders).
 * These are read whatever they score, so a name must really have been given: a
 * question about the library may name an item loosely, any other must say all of
 * a title that has more than one word.
 */
export async function folderScopedItemIds(
  userId: string,
  query: string,
  { loose, cap = 12 }: { loose: boolean; cap?: number },
): Promise<string[]> {
  const qTokens = structTokens(query);
  if (qTokens.length === 0) return [];

  const [folders, items] = await Promise.all([
    db
      .select({ id: directoryFolders.id, name: directoryFolders.name, parentId: directoryFolders.parentId })
      .from(directoryFolders)
      .where(eq(directoryFolders.userId, userId)),
    db
      .select({ id: directoryItems.id, title: directoryItems.title, folderId: directoryItems.folderId })
      .from(directoryItems)
      .where(eq(directoryItems.userId, userId)),
  ]);

  // 1) Folders whose name strongly overlaps the query (≥50% of name tokens).
  const matchedFolders = folders.filter((f) => loose && coverage(structTokens(f.name), qTokens) >= 0.5);
  const wantedFolders = new Set<string>();
  const addWithDescendants = (id: string) => {
    if (wantedFolders.has(id)) return;
    wantedFolders.add(id);
    for (const c of folders) if (c.parentId === id) addWithDescendants(c.id);
  };
  matchedFolders.forEach((m) => addWithDescendants(m.id));

  // 2) Score every item: folder-scope membership OR title overlap.
  const scored: { id: string; score: number }[] = [];
  for (const it of items) {
    let score = 0;
    if (it.folderId && wantedFolders.has(it.folderId)) score += 1; // in a named folder
    const title = structTokens(it.title);
    const titleCov = coverage(title, qTokens);
    if (loose ? titleCov >= 0.5 : titleCov === 1 && title.length > 1) score += 1 + titleCov; // title strongly matches
    if (score > 0) scored.push({ id: it.id, score });
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, cap)
    .map((s) => s.id);
}
