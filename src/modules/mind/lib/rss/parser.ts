import Parser from "rss-parser";
import { fetchOutside, NotPublicError, TooLargeError } from "@/lib/net/outside";

type CustomItem = {
  contentEncoded?: string;
  "content:encoded"?: string;
  author?: string;
};

export type NormalizedFeed = {
  title: string;
  description?: string;
  siteUrl?: string;
  iconUrl?: string;
  items: NormalizedItem[];
  // HTTP cache validators from the response, for conditional GET next time.
  etag?: string | null;
  lastModified?: string | null;
};

/** Returned instead of a NormalizedFeed when the origin answers 304 Not Modified. */
export type NotModified = { notModified: true };

export type Conditional = { etag?: string | null; lastModified?: string | null };

export type NormalizedItem = {
  guid: string;
  url: string;
  title: string;
  author?: string;
  excerpt?: string;
  content?: string;
  publishDate?: Date;
  imageUrl?: string;
};

// We fetch the feed ourselves (below) rather than letting rss-parser's
// parseURL do it, so we control the timeout and where it may go, send a
// browser-like User-Agent (many origins 403 a bot UA), and retry transient
// blocks. The parser is used only to PARSE the fetched XML.
const parser: Parser<Record<string, never>, CustomItem> = new Parser({
  customFields: {
    item: [
      ["content:encoded", "contentEncoded"],
      ["media:thumbnail", "mediaThumbnail"],
    ],
  },
});

// A real browser UA — plain bot UAs get 403'd by Cloudflare/WAF on many news
// sites (RT, Bloomberg, WEF, sciencemag, …).
export const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

// Per-attempt fetch timeout. No longer squeezed under an 8-second run budget,
// but still deliberately short: a feed that hasn't answered in 15 seconds is
// not going to, and the point is to abort it rather than let it hold a
// concurrency slot its batch-mates could be using.
const FETCH_TIMEOUT_MS = 15_000;
// A podcast's feed can hold every episode it ever had.
const MOST_BYTES = 30_000_000;

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

type FetchResult =
  | { notModified: true }
  | { notModified: false; text: string; etag: string | null; lastModified: string | null };

/** How long a site that says "too many requests" wants us to wait, within reason. */
export function pauseFor(retryAfter: string | null, now = Date.now()): number {
  const seconds = Number(retryAfter);
  const ms = !retryAfter ? NaN : Number.isNaN(seconds) ? Date.parse(retryAfter) - now : seconds * 1000;
  return Number.isNaN(ms) ? 2_000 : Math.min(Math.max(ms, 1_000), 15_000);
}

/**
 * Fetch the raw feed XML with a bounded timeout, browser UA, and a single
 * retry on bot-block (403) / rate-limit (429). We do NOT retry timeouts — the
 * origin is already slow and a second 6s wait would blow the run budget.
 *
 * Sends conditional headers (If-None-Match / If-Modified-Since) when prior
 * validators are known, so an unchanged feed answers 304 with no body — we skip
 * the download AND the parse entirely. Most feeds are unchanged between syncs,
 * so this is the single biggest sync speedup.
 */
async function fetchFeedText(url: string, conditional?: Conditional): Promise<FetchResult> {
  let lastError = "";
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const headers: Record<string, string> = {
        "User-Agent": BROWSER_UA,
        Accept:
          "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.7",
        "Accept-Language": "en-US,en;q=0.9",
      };
      if (conditional?.etag) headers["If-None-Match"] = conditional.etag;
      if (conditional?.lastModified) headers["If-Modified-Since"] = conditional.lastModified;

      const res = await fetchOutside(url, { headers, timeoutMs: FETCH_TIMEOUT_MS, maxBytes: MOST_BYTES });
      // 304: nothing changed since last sync — cheapest possible path.
      if (res.status === 304) return { notModified: true };
      if (res.ok)
        return {
          notModified: false,
          text: res.text,
          etag: res.headers.get("etag"),
          lastModified: res.headers.get("last-modified"),
        };

      lastError = `Status code ${res.status}`;
      // Retry once on transient blocks; for as long as the site asks on a 429.
      if (attempt === 0 && (res.status === 403 || res.status === 429)) {
        await delay(res.status === 429 ? pauseFor(res.headers.get("retry-after")) : 400);
        continue;
      }
      throw new Error(lastError);
    } catch (err) {
      // Timeouts/aborts: don't retry (already slow). Other network errors
      // (DNS, reset) fail fast, so one quick retry is cheap and worthwhile.
      const isAbort = err instanceof Error && err.name === "TimeoutError";
      const isFinal = isAbort || err instanceof NotPublicError || err instanceof TooLargeError;
      if (attempt === 0 && !isFinal && !lastError) {
        lastError = err instanceof Error ? err.message : String(err);
        await delay(400);
        continue;
      }
      if (isAbort) throw new Error(`Timed out after ${FETCH_TIMEOUT_MS}ms`);
      throw err instanceof Error ? err : new Error(String(err));
    }
  }
  throw new Error(lastError || "Fetch failed");
}

function stripHtml(html: string | undefined): string | undefined {
  if (!html) return undefined;
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractFirstImage(html: string | undefined): string | undefined {
  if (!html) return undefined;
  const m = html.match(/<img[^>]+src=["']([^"']+)["']/i);
  return m?.[1];
}

function safeDate(s: string | undefined): Date | undefined {
  if (!s) return undefined;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

/**
 * A value only if it carries something. Feeds are full of empty elements, and
 * an empty element parses as "" — which survives `??` and every other nullish
 * check, so it silently becomes real data. Use this wherever a feed value has
 * a fallback.
 */
function nonBlank(value: string | null | undefined): string | undefined {
  return value && value.trim() ? value : undefined;
}

export async function fetchAndParseFeed(url: string): Promise<NormalizedFeed>;
export async function fetchAndParseFeed(
  url: string,
  conditional: Conditional,
): Promise<NormalizedFeed | NotModified>;
export async function fetchAndParseFeed(
  url: string,
  conditional?: Conditional,
): Promise<NormalizedFeed | NotModified> {
  const fetched = await fetchFeedText(url, conditional);
  if (fetched.notModified) return { notModified: true };
  const xml = fetched.text;
  const feed = await parser.parseString(xml);
  const siteUrl = feed.link ?? undefined;
  const iconUrl = siteUrl
    ? `https://www.google.com/s2/favicons?sz=64&domain_url=${encodeURIComponent(siteUrl)}`
    : undefined;

  const items: NormalizedItem[] = (feed.items ?? []).flatMap((item) => {
    const url = item.link;
    if (!url) return [];
    // `?? url` is not enough on its own: an empty <guid></guid> element parses
    // as "", which is not nullish, so every item in such a feed took the same
    // empty guid. articles has UNIQUE (feed_id, guid) and the insert is
    // onConflictDoNothing, so only the FIRST item was ever stored and the rest
    // of the feed silently disappeared on every sync.
    const guid = nonBlank(item.guid) ?? url;
    const content = item.contentEncoded ?? item["content:encoded"] ?? item.content;
    const excerpt = stripHtml(item.contentSnippet ?? item.summary ?? content)?.slice(0, 500);
    return [
      {
        guid,
        url,
        // Same trap: <title></title> or <title>   </title> would otherwise
        // store a blank title and render as an unclickable empty row.
        title: (nonBlank(item.title) ?? "Untitled").trim(),
        author: nonBlank(item.creator) ?? nonBlank(item.author),
        excerpt,
        content,
        publishDate: safeDate(item.isoDate ?? item.pubDate),
        imageUrl: extractFirstImage(content),
      },
    ];
  });

  return {
    title: (nonBlank(feed.title) ?? new URL(url).hostname).trim(),
    description: feed.description ?? undefined,
    siteUrl,
    iconUrl,
    items,
    etag: fetched.etag,
    lastModified: fetched.lastModified,
  };
}
