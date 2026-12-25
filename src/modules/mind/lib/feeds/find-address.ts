import { Parser } from "htmlparser2";
import { fetchOutside } from "@/lib/net/outside";
import { BROWSER_UA, fetchAndParseFeed } from "@/modules/mind/lib/rss/parser";

const FEED_TYPES = ["application/rss+xml", "application/atom+xml"];
/** Where sites usually keep one, for a page that doesn't say. */
const USUAL = ["/feed", "/rss", "/rss.xml", "/feed.xml", "/atom.xml"];
const PAGE_MS = 10_000;
const PAGE_BYTES = 10_000_000;
const MOST = 8;

/** The feeds a web page says it has. */
export function feedLinks(html: string, base: string): string[] {
  const found = new Set<string>();
  const reader = new Parser({
    onopentag(name, { rel, type, href }) {
      if (name !== "link" || !href || !rel?.toLowerCase().split(/\s+/).includes("alternate")) return;
      if (FEED_TYPES.includes(type?.toLowerCase().trim() ?? "") && URL.canParse(href, base)) found.add(new URL(href, base).toString());
    },
  });
  reader.end(html);
  return [...found].filter((url) => /^https?:/.test(url));
}

async function linksOn(page: string): Promise<string[]> {
  try {
    const there = await fetchOutside(page, { headers: { "User-Agent": BROWSER_UA, Accept: "text/html" }, timeoutMs: PAGE_MS, maxBytes: PAGE_BYTES });
    return there.ok ? feedLinks(there.text, there.url) : [];
  } catch {
    return [];
  }
}

/** Looks on the site itself for where a feed has gone. Null when there is none to be found. */
export async function findAddress(feed: { url: string; siteUrl: string | null }): Promise<{ url: string; title: string } | null> {
  const home = new URL(feed.siteUrl && URL.canParse(feed.siteUrl) ? feed.siteUrl : feed.url);
  const pages = [...new Set([home.toString(), `${home.origin}/`])];
  const named = (await Promise.all(pages.map(linksOn))).flat();
  const candidates = [...new Set([...named, ...USUAL.map((path) => home.origin + path)])].filter((url) => url !== feed.url);
  // One at a time, so the page's own order decides and the site isn't rushed.
  for (const url of candidates.slice(0, MOST)) {
    const there = await fetchAndParseFeed(url).catch(() => null);
    if (there) return { url, title: there.title };
  }
  return null;
}
