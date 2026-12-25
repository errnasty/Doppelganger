import { sql, type SQL } from "drizzle-orm";
import { EMBEDDING_DIMS } from "@/modules/mind/db/schema";

export type EmbeddingInputType = "document" | "query";

export interface EmbeddingsProvider {
  name: string;
  model: string;
  dims: number;
  /** Embed a batch of strings. Inputs are truncated to a safe per-item budget by the caller. */
  embed(texts: string[], inputType?: EmbeddingInputType): Promise<number[][]>;
}

// The provider object is immutable for a given process (it only reads env at
// construction). getEmbeddingsProvider() runs on every embed + RAG call, so
// build it once and reuse instead of re-allocating closures + re-reading env
// each time. Provider choice is fixed at startup; switching requires a restart.
let cachedProvider: EmbeddingsProvider | null = null;

/** Lazily resolve the provider so missing keys don't crash unrelated code paths. */
export function getEmbeddingsProvider(): EmbeddingsProvider {
  if (cachedProvider) return cachedProvider;
  const provider = (process.env.EMBEDDINGS_PROVIDER ?? "openai").toLowerCase();
  switch (provider) {
    case "openai":
      cachedProvider = openaiEmbeddings();
      break;
    case "voyage":
      cachedProvider = voyageEmbeddings();
      break;
    default:
      throw new Error(`Unknown EMBEDDINGS_PROVIDER: ${provider}`);
  }
  return cachedProvider;
}

// ── OpenAI ───────────────────────────────────────────────────────────
// text-embedding-3-small natively returns 1536 dims but supports `dimensions`
// truncation to match our 1024-dim pgvector column (which matches Voyage native).

/** A whole batch takes a second or two. Whoever is waiting can go on without. */
const EMBED_TIMEOUT_MS = 30_000;

function openaiEmbeddings(): EmbeddingsProvider {
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.EMBEDDINGS_MODEL ?? "text-embedding-3-small";
  return {
    name: "openai",
    model,
    dims: EMBEDDING_DIMS,
    async embed(texts /* inputType is ignored — OpenAI's space is symmetric */) {
      if (!apiKey) throw new Error("OPENAI_API_KEY not configured");
      if (texts.length === 0) return [];
      const res = await fetch("https://api.openai.com/v1/embeddings", {
        method: "POST",
        signal: AbortSignal.timeout(EMBED_TIMEOUT_MS),
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ model, input: texts, dimensions: EMBEDDING_DIMS }),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(`OpenAI embeddings ${res.status}: ${text.slice(0, 200)}`);
      }
      const data = (await res.json()) as { data: Array<{ embedding: number[] }> };
      return data.data.map((d) => d.embedding);
    },
  };
}

// ── Voyage AI ────────────────────────────────────────────────────────
// Anthropic's documented embeddings partner. voyage-3-large is their best model;
// 1024 dims native, matches our schema exactly. No output_dimension override needed.

function voyageEmbeddings(): EmbeddingsProvider {
  const apiKey = process.env.VOYAGE_API_KEY;
  const model = process.env.EMBEDDINGS_MODEL ?? "voyage-3-large";
  return {
    name: "voyage",
    model,
    dims: EMBEDDING_DIMS,
    async embed(texts, inputType = "document") {
      if (!apiKey) throw new Error("VOYAGE_API_KEY not configured");
      if (texts.length === 0) return [];
      const res = await fetch("https://api.voyageai.com/v1/embeddings", {
        method: "POST",
        signal: AbortSignal.timeout(EMBED_TIMEOUT_MS),
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          input: texts,
          input_type: inputType,
        }),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(`Voyage embeddings ${res.status}: ${text.slice(0, 200)}`);
      }
      const data = (await res.json()) as { data: Array<{ embedding: number[] }> };
      return data.data.map((d) => d.embedding);
    },
  };
}

// ── Helpers ──────────────────────────────────────────────────────────

/** Trim a long string for embedding. OpenAI accepts up to ~8k tokens; keep well under. */
export function clampForEmbedding(text: string, maxChars = 8000): string {
  if (!text) return "";
  if (text.length <= maxChars) return text;
  return text.slice(0, maxChars);
}

/** Convert a number[] to the literal pgvector string format Postgres expects: `[0.1,0.2,...]`. */
export function toVectorLiteral(v: number[]): string {
  return `[${v.join(",")}]`;
}

/**
 * The SQL type of every stored embedding column — see `EMBEDDING_TABLES` and
 * the note above `articleEmbeddings` in src/modules/mind/db/schema.ts.
 */
export const EMBEDDING_SQL_TYPE = `halfvec(${EMBEDDING_DIMS})`;

/**
 * A query vector, bound as a parameter and cast to the stored column type.
 *
 * Always go through this rather than writing the cast inline. pgvector defines
 * no `halfvec <=> vector` operator, so a query vector cast to the wrong type
 * fails loudly at runtime instead of silently comparing the wrong thing — but
 * only if there is a single place to keep in step with the schema.
 *
 * The returned fragment can be interpolated more than once in the same query
 * (distance in the projection, distance again in ORDER BY); each use binds its
 * own parameter, which is what the previous inline casts did too.
 */
export function embeddingParam(vec: number[] | string): SQL {
  const literal = typeof vec === "string" ? vec : toVectorLiteral(vec);
  return sql`${literal}::${sql.raw(EMBEDDING_SQL_TYPE)}`;
}
