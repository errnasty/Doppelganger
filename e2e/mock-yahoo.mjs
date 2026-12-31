// Pretends to be Yahoo Finance: search and price charts, in its own shapes.
const DAY = 86_400;
const LISTINGS = {
  // The same fund on two exchanges. Only the dollar one is what the broker means.
  "VWRA.SW": { currency: "CHF", price: 131 },
  "VWRA.L": { currency: "USD", price: 150, pays: 0.75 },
  "D05.SI": { currency: "SGD", price: 61 },
  // What a dollar is worth, up a tenth in a year like everything here.
  "USDSGD=X": { currency: "SGD", price: 1.35 },
};

/**
 * @param {URL} url
 * @returns {[number, object]}
 */
export function yahoo(url) {
  const path = url.pathname.slice("/yahoo".length);
  if (path === "/v1/finance/search") {
    const asked = url.searchParams.get("q");
    const quotes = Object.keys(LISTINGS)
      .filter((s) => s.startsWith(`${asked}.`))
      .map((symbol) => ({ symbol, quoteType: asked === "D05" ? "EQUITY" : "ETF", exchDisp: symbol.endsWith(".L") ? "London" : "Elsewhere" }));
    return [200, { quotes }];
  }
  const symbol = decodeURIComponent(path.split("/").at(-1));
  const it = LISTINGS[symbol];
  if (!it) return [404, { chart: { result: null, error: { code: "Not Found" } } }];
  const weekly = url.searchParams.get("interval") === "1wk";
  const [count, step] = weekly ? [260, 7 * DAY] : [365, DAY];
  const now = Math.floor(Date.now() / 1000);
  const timestamp = Array.from({ length: count }, (_, i) => now - (count - 1 - i) * step);
  // Up a tenth a year, ending on today's price.
  const close = timestamp.map((t) => it.price * (1 - (0.1 * (now - t)) / (365 * DAY)));
  const dividends = it.pays && Object.fromEntries([40, 220, 500].map((ago) => [now - ago * DAY, { amount: it.pays, date: now - ago * DAY }]));
  const meta = {
    currency: it.currency,
    gmtoffset: 28_800,
    regularMarketPrice: it.price,
    regularMarketTime: now,
    regularMarketChangePercent: 0.4,
    fiftyTwoWeekHigh: it.price * 1.05,
    fiftyTwoWeekLow: it.price * 0.85,
    longName: symbol.startsWith("VWRA") ? "Vanguard FTSE All-World UCITS ETF" : "DBS Group Holdings Ltd",
  };
  return [200, { chart: { result: [{ meta, timestamp, events: dividends ? { dividends } : undefined, indicators: { quote: [{ close }] } }], error: null } }];
}
