/**
 * The contract every public trending signal implements.
 *
 * The sources are wildly different — GDELT counts articles worldwide, Hacker
 * News counts upvotes, Google News publishes a ranked list, Google Trends
 * publishes search spikes. Rather than teach the scorer about each of them,
 * every source normalizes into the same two shapes:
 *
 *   - `terms`: what the world is talking about, weighted 0–1 WITHIN that
 *     source. Used to boost the user's own articles.
 *   - `stories`: specific big articles, used only for the "you're missing this"
 *     section. Never mixed into the user's queue.
 *
 * Normalizing inside each source is what stops whichever signal happens to use
 * the largest raw numbers from dominating the blend.
 */

/** Source ids, also the value stored in `trending_terms.source`. */
export const TRENDING_SOURCES = ["gdelt", "gnews", "trends", "hn"] as const;
export type TrendingSourceId = (typeof TRENDING_SOURCES)[number];

export type TrendingTerm = {
  /** Normalized by `normalizeTerm` — lowercase, punctuation-stripped. */
  term: string;
  /** 0–1 within this source. */
  weight: number;
  /** Desk id from `src/modules/mind/lib/today/topics.ts`, when the source implies one. */
  topicId?: string | null;
};

export type ExternalStory = {
  url: string;
  title: string;
  outlet?: string | null;
  topicId?: string | null;
  /** 0–1 within this source. */
  volume: number;
  /** Distinct outlets, where the source reports it. */
  sourceCount?: number;
  publishedAt?: Date | null;
};

export type SignalResult = {
  source: TrendingSourceId;
  terms: TrendingTerm[];
  stories: ExternalStory[];
  /** Set when the source failed; the run continues without it. */
  error?: string;
};

export function emptyResult(source: TrendingSourceId, error?: string): SignalResult {
  return { source, terms: [], stories: [], error };
}

/**
 * A real browser UA. Plain bot UAs get 403'd by Cloudflare/WAF on a lot of news
 * infrastructure — same reason `src/modules/mind/lib/rss/parser.ts` sends one.
 */
export const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

/**
 * How long a source may take. They're slowest on the hour, when everyone's
 * scheduled jobs ask at once: Hacker News takes up to half a minute then, and
 * GDELT over ten seconds at any time. Nothing waits for them but this job.
 */
export const SIGNAL_TIMEOUT_MS = 40_000;
/** GDELT takes one question every five seconds. */
const ASK_AGAIN_MS = 6_000;

export type Fetched = { text: string; error?: undefined } | { text?: undefined; error: string };

/**
 * Asks a source, and once more if it was busy. Never throws: a source that
 * doesn't answer leaves the others to go on, and says why in the job's log.
 */
export async function fetchSignal(url: string, { waitMs = ASK_AGAIN_MS }: { waitMs?: number } = {}): Promise<Fetched> {
  let error = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await new Promise((done) => setTimeout(done, waitMs));
    try {
      const res = await fetch(url, {
        // Covers reading the answer too.
        signal: AbortSignal.timeout(SIGNAL_TIMEOUT_MS),
        headers: { "user-agent": BROWSER_UA, accept: "*/*" },
      });
      if (res.ok) return { text: await res.text() };
      error = `answered ${res.status}`;
      if (res.status !== 429 && res.status < 500) break;
    } catch (err) {
      if (err instanceof Error && err.name === "TimeoutError") return { error: `no answer in ${SIGNAL_TIMEOUT_MS / 1000} seconds` };
      const cause = err instanceof Error && err.cause instanceof Error ? `: ${err.cause.message}` : "";
      error = `couldn't be reached${cause}`;
    }
  }
  return { error };
}
