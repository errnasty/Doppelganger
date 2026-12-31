import { z } from "zod";
import { addDays } from "@/lib/days";

// Yahoo Finance's own web addresses for prices and search. They are not an
// official service: they need no account, but can change or stop without notice,
// so whatever uses this has to do without it too. Only a symbol is ever sent.

export type Close = [day: string, price: number];

export type Listing = {
  /** Yahoo's own symbol, with the exchange at its end: "D05.SI". */
  yahoo: string;
  name: string | null;
  kind: "ETF" | "Stock" | "Fund";
  exchange: string | null;
  sector: string | null;
  industry: string | null;
  price: number;
  /** When that price was made, as an ISO time. */
  at: string;
  /** Against the close before, as a share: 0.012 is 1.2% up. */
  dayChange: number | null;
  /** Lowest and highest in the last 52 weeks. */
  low: number | null;
  high: number | null;
  /** Five years: by week at first, by day in the last year. */
  closes: Close[];
  /** What one share paid, in the last five years. */
  dividends: Close[];
};

const SITE = () => (process.env.YAHOO_URL ?? "https://query1.finance.yahoo.com").replace(/\/+$/, "");
const KINDS: Record<string, Listing["kind"]> = { EQUITY: "Stock", ETF: "ETF", MUTUALFUND: "Fund" };
/** Exchanges that quote in hundredths, and the currency those are part of. */
const HUNDREDTHS: Record<string, string> = { GBp: "GBP", GBX: "GBP", ZAc: "ZAR", ILA: "ILS" };
/** How far Yahoo's price may be from the broker's on the same day and still be the same thing. */
export const SAME_WITHIN = 0.05;
const MOST_TRIED = 4;

async function get(path: string): Promise<unknown> {
  const res = await fetch(`${SITE()}${path}`, {
    // Yahoo turns away anything that names no browser.
    headers: { "User-Agent": "Mozilla/5.0 (compatible)" },
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  // How it says there is no such symbol.
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Yahoo Finance answered ${res.status}`);
  return res.json();
}

const searchSchema = z.object({
  quotes: z.array(
    z.object({
      symbol: z.string(),
      quoteType: z.string().optional(),
      exchDisp: z.string().optional(),
      sectorDisp: z.string().optional(),
      industryDisp: z.string().optional(),
    }),
  ),
});
type Quote = z.infer<typeof searchSchema>["quotes"][number];

const chartSchema = z.object({
  chart: z.object({
    result: z
      .array(
        z.object({
          meta: z.object({
            currency: z.string().nullish(),
            gmtoffset: z.number(),
            regularMarketPrice: z.number(),
            regularMarketTime: z.number(),
            regularMarketChangePercent: z.number().nullish(),
            fiftyTwoWeekHigh: z.number().nullish(),
            fiftyTwoWeekLow: z.number().nullish(),
            longName: z.string().nullish(),
            shortName: z.string().nullish(),
            fullExchangeName: z.string().nullish(),
          }),
          timestamp: z.array(z.number()).default([]),
          events: z.object({ dividends: z.record(z.string(), z.object({ amount: z.number(), date: z.number() })).optional() }).optional(),
          indicators: z.object({ quote: z.array(z.object({ close: z.array(z.number().nullable()).optional() })) }),
        }),
      )
      .nullable(),
  }),
});

/** One chart, in whole units of its currency. Null when Yahoo has no such symbol. */
async function chart(symbol: string, range: string, interval: string) {
  const said = await get(`/v8/finance/chart/${encodeURIComponent(symbol)}?${new URLSearchParams({ range, interval, events: "div" })}`);
  const found = said ? chartSchema.parse(said).chart.result?.[0] : null;
  if (!found) return null;
  const { meta } = found;
  const part = HUNDREDTHS[meta.currency ?? ""];
  const whole = (n: number) => Number((part ? n / 100 : n).toFixed(6));
  /** The date where it is traded. */
  const dayOf = (seconds: number) => new Date((seconds + meta.gmtoffset) * 1000).toISOString().slice(0, 10);
  const close = found.indicators.quote[0]?.close ?? [];
  return {
    meta,
    whole,
    currency: part ?? meta.currency ?? "",
    closes: found.timestamp.flatMap((t, i): Close[] => (close[i] ? [[dayOf(t), whole(close[i])]] : [])),
    dividends: Object.values(found.events?.dividends ?? {})
      .map((d): Close => [dayOf(d.date), whole(d.amount)])
      .sort(([a], [b]) => a.localeCompare(b)),
  };
}

/** The last close on or before a day, unless that is more than a week earlier. */
export function closeOn(closes: Close[], day: string): Close | null {
  const last = closes.findLast(([d]) => d <= day);
  return last && last[0] >= addDays(day, -7) ? last : null;
}

/** How Yahoo writes a symbol, before the exchange: "BRK B" is "BRK-B", and Hong Kong's have four digits. */
export const baseOf = (symbol: string, currency: string) =>
  currency === "HKD" && /^\d+$/.test(symbol) ? symbol.padStart(4, "0") : symbol.trim().toUpperCase().replace(/[ .]/g, "-");

type Asked = { symbol: string; currency: string; day: string; price: number };

/**
 * The listing a broker means. A symbol alone isn't enough, since several
 * exchanges can use the same one, so its currency has to agree as well, and
 * its price on the day the broker reported. Null when none does.
 */
export async function findListing({ symbol, currency, day, price }: Asked): Promise<Listing | null> {
  const base = baseOf(symbol, currency);
  const search = new URLSearchParams({ q: currency === "HKD" ? `${base}.HK` : base, quotesCount: "10", newsCount: "0" });
  const { quotes } = searchSchema.parse((await get(`/v1/finance/search?${search}`)) ?? { quotes: [] });
  const named = quotes.filter((q) => KINDS[q.quoteType ?? ""] && q.symbol.split(".")[0] === base).slice(0, MOST_TRIED);
  for (const quote of named) {
    const year = await chart(quote.symbol, "1y", "1d");
    if (year?.currency !== currency) continue;
    const then = closeOn(year.closes, day);
    if (!then || Math.abs(then[1] / price - 1) > SAME_WITHIN) continue;
    return listing(quote, year);
  }
  return null;
}

/** One listing by Yahoo's own name for it, such as an index fund or a pair of currencies. */
export async function openListing(symbol: string, currency: string): Promise<Listing | null> {
  const year = await chart(symbol, "1y", "1d");
  return year?.currency === currency ? listing({ symbol }, year) : null;
}

/** The same listing again, with today's prices. */
export async function refreshListing(old: Listing): Promise<Listing | null> {
  const year = await chart(old.yahoo, "1y", "1d");
  if (!year) return null;
  const fresh = await listing({ symbol: old.yahoo }, year);
  return { ...fresh, kind: old.kind, exchange: old.exchange, sector: old.sector, industry: old.industry };
}

async function listing(quote: Quote, year: NonNullable<Awaited<ReturnType<typeof chart>>>): Promise<Listing> {
  const long = await chart(quote.symbol, "5y", "1wk");
  const { meta, whole } = year;
  const byDayFrom = year.closes[0]?.[0] ?? "";
  return {
    yahoo: quote.symbol,
    name: meta.longName ?? meta.shortName ?? null,
    kind: KINDS[quote.quoteType ?? ""] ?? "Stock",
    exchange: quote.exchDisp ?? meta.fullExchangeName ?? null,
    sector: quote.sectorDisp ?? null,
    industry: quote.industryDisp ?? null,
    price: whole(meta.regularMarketPrice),
    at: new Date(meta.regularMarketTime * 1000).toISOString(),
    dayChange: meta.regularMarketChangePercent == null ? null : meta.regularMarketChangePercent / 100,
    low: meta.fiftyTwoWeekLow == null ? null : whole(meta.fiftyTwoWeekLow),
    high: meta.fiftyTwoWeekHigh == null ? null : whole(meta.fiftyTwoWeekHigh),
    closes: [
      // A week is dated by its Monday, and closes on its Friday.
      ...(long?.closes ?? []).map(([day, price]): Close => [addDays(day, 4), price]).filter(([day]) => day < byDayFrom),
      ...year.closes,
    ],
    dividends: long?.dividends ?? year.dividends,
  };
}
