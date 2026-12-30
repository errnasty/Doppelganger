import { describe } from "@/lib/problems/describe";
import { sql, type SQL } from "drizzle-orm";
import { db } from "@/lib/db";
import { clampForEmbedding, embeddingParam, getEmbeddingsProvider } from "@/modules/mind/lib/embeddings";
import { judge } from "./judge";
import { byItem, fuse, likeliest, readable, splitPassages, type Found, type LibraryKind, type Passage } from "./passages";

/** A piece of an item as it is stored: part of a document, or a whole note or article. */
export type Piece = { key: string; itemId: string; title: string; kind: LibraryKind; part: number; text: string; cosine: number | null };

const EACH = 16;
const MOST_PIECES = 20;
const PER_PIECE = 4;
const MOST_KEPT = 8;
/** How much of a long note or article is looked through. */
const ITEM_CHARS = 24_000;

type Row = { item_id: string; title: string; kind: LibraryKind; part: number; text: string | null; cosine: number | null };

const mine = (userId: string, only?: string[]): SQL =>
  only ? sql`di.user_id = ${userId} and di.id = any(${sql.param(only)}::uuid[])` : sql`di.user_id = ${userId}`;
/** The question's words, any of which may match. Postgres leaves out "the", "my" and the like. */
const anyWord = (query: string): SQL => sql`replace(plainto_tsquery('english', ${query})::text, '&', '|')::tsquery`;
/** The same words the index is built on (migration 0026). */
const chunkWords = sql.raw("to_tsvector('english', c.content)");
const itemText = sql`left(coalesce(di.content, a.full_text, a.excerpt, ''), ${sql.raw(String(ITEM_CHARS))})`;

async function rows(run: () => Promise<unknown>): Promise<Row[] | null> {
  try {
    return (await run()) as Row[];
  } catch (err) {
    // One search failing leaves the others.
    console.warn("library search failed (skipping):", describe(err).detail);
    return null;
  }
}

function byMeaning(userId: string, vector: number[], only?: string[]) {
  const v = embeddingParam(vector);
  return [
    rows(() => db.execute(sql`
      select di.id as item_id, di.title, di.kind, c.chunk_index as part, c.content as text, 1 - (c.embedding <=> ${v}) as cosine
      from directory_items di join document_chunks c on c.document_id = di.document_id
      where ${mine(userId, only)} and di.kind = 'uploaded_document' and c.embedding is not null
      order by c.embedding <=> ${v} limit ${EACH}`)),
    rows(() => db.execute(sql`
      select di.id as item_id, di.title, di.kind, 0 as part, ${itemText} as text, 1 - (e.embedding <=> ${v}) as cosine
      from directory_items di join articles a on a.id = di.article_id join article_embeddings e on e.article_id = a.id
      where ${mine(userId, only)} and di.kind = 'saved_article'
      order by e.embedding <=> ${v} limit ${EACH}`)),
    rows(() => db.execute(sql`
      select di.id as item_id, di.title, di.kind, 0 as part, left(di.content, ${ITEM_CHARS}) as text, 1 - (di.embedding <=> ${v}) as cosine
      from directory_items di
      where ${mine(userId, only)} and di.kind = 'user_note' and di.embedding is not null
      order by di.embedding <=> ${v} limit ${EACH}`)),
  ];
}

function byWords(userId: string, query: string, vector: number[] | null, only?: string[]) {
  const q = anyWord(query);
  const near = (column: string): SQL => (vector ? sql`1 - (${sql.raw(column)} <=> ${embeddingParam(vector)})` : sql`null::float8`);
  return [
    rows(() => db.execute(sql`
      select di.id as item_id, di.title, di.kind, c.chunk_index as part, c.content as text, ${near("c.embedding")} as cosine
      from directory_items di join document_chunks c on c.document_id = di.document_id
      where ${mine(userId, only)} and c.user_id = ${userId} and di.kind = 'uploaded_document' and ${chunkWords} @@ ${q}
      order by ts_rank(${chunkWords}, ${q}, 1) desc limit ${EACH}`)),
    rows(() => db.execute(sql`
      select item_id, title, kind, 0 as part, text, cosine from (
        select di.id as item_id, di.title, di.kind, ${itemText} as text, ${near("coalesce(di.embedding, e.embedding)")} as cosine,
          to_tsvector('english', di.title || ' ' || ${itemText}) as words
        from directory_items di left join articles a on a.id = di.article_id left join article_embeddings e on e.article_id = a.id
        where ${mine(userId, only)} and di.kind <> 'uploaded_document'
      ) own
      where words @@ ${q} order by ts_rank(words, ${q}, 1) desc limit ${EACH}`)),
  ];
}

/**
 * The pieces closest to these questions, by meaning and by words together.
 * `searchable` is false when nothing here has a vector yet.
 */
export async function findPieces(userId: string, queries: string[], only?: string[]): Promise<{ pieces: Piece[]; searchable: boolean }> {
  if (only?.length === 0) return { pieces: [], searchable: true };
  const vectors = await getVectors(queries);
  const lists = await Promise.all(
    queries.map(async (query, i) => {
      const vector = vectors?.[i] ?? null;
      const [meaning, spelled] = await Promise.all([
        Promise.all(vector ? byMeaning(userId, vector, only) : []),
        Promise.all(byWords(userId, query, vector, only)),
      ]);
      return { meaning, spelled };
    }),
  );
  const all = lists.flatMap((l) => [...l.meaning, ...l.spelled]);
  if (all.every((l) => l === null)) throw new Error("No search of the library worked");
  const pieces = new Map<string, Piece>();
  const keysOf = (list: Row[] | null) =>
    (list ?? []).map((r) => {
      const key = `${r.item_id}:${r.part}`;
      const cosine = r.cosine === null ? null : Number(r.cosine);
      const before = pieces.get(key);
      if (!before || (cosine ?? 0) > (before.cosine ?? 0)) {
        pieces.set(key, { key, itemId: r.item_id, title: r.title, kind: r.kind, part: Number(r.part), text: r.kind === "saved_article" ? readable(r.text ?? "") : (r.text ?? ""), cosine });
      }
      return key;
    });
  // The three kinds are one list by meaning: their scores can be compared.
  const ranked = lists.flatMap(({ meaning, spelled }) => [
    keysOf(meaning.flatMap((l) => l ?? []).sort((a, b) => Number(b.cosine) - Number(a.cosine))),
    ...spelled.map(keysOf),
  ]);
  return {
    pieces: fuse(ranked).map((key) => pieces.get(key)!),
    searchable: !vectors || lists.some((l) => l.meaning.some((m) => m?.length)),
  };
}

async function getVectors(queries: string[]): Promise<number[][] | null> {
  try {
    return await getEmbeddingsProvider().embed(queries.map((q) => clampForEmbedding(q)), "query");
  } catch (err) {
    console.warn("library: searching by words alone:", describe(err).detail);
    return null;
  }
}

const toPassages = (pieces: Piece[], question: string): Passage[] =>
  pieces.flatMap(({ itemId, title, kind, part, text, cosine }) =>
    likeliest(splitPassages(text), question, PER_PIECE).map((p) => ({ itemId, title, kind, cosine, text: p.text, at: part * 1000 + p.at })),
  );

/**
 * What the library holds that an answer to this needs, which may be nothing.
 * The first question is the whole of it; the others are parts worth looking for.
 */
export async function searchLibrary(
  userId: string,
  queries: string[],
  opts: { personal?: boolean; askUnsure?: boolean; only?: string[] } = {},
): Promise<{ found: Found[]; searchable: boolean }> {
  const { pieces, searchable } = await findPieces(userId, queries, opts.only);
  const passages = toPassages(pieces.slice(0, MOST_PIECES), queries.join(" "));
  const kept = await judge(queries.join("\n"), passages, { ...opts, enough: MOST_KEPT });
  return { found: byItem(kept.slice(0, MOST_KEPT)), searchable };
}

/** The parts of these items closest to a text, for a long item that was asked for by name. */
export async function partsOf(userId: string, itemIds: string[], text: string, most = 3): Promise<Map<string, string[]>> {
  const { pieces } = await findPieces(userId, [text], itemIds);
  const parts = new Map<string, string[]>();
  for (const p of pieces) {
    const own = parts.get(p.itemId) ?? [];
    if (own.length < most) parts.set(p.itemId, [...own, p.text]);
  }
  return parts;
}
