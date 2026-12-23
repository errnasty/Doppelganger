import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { check, moves, placeInYear, yearOfDividends } from "./facts";
import { baseOf, findListing, refreshListing, type Close } from "./yahoo";

const at = (day: string) => Date.parse(`${day}T08:00:00Z`) / 1000;
const chart = (currency: string, closes: [string, number | null][], dividends: Close[] = []) => ({
  chart: {
    result: [
      {
        meta: { currency, gmtoffset: 0, regularMarketPrice: closes.at(-1)![1], regularMarketTime: at(closes.at(-1)![0]), fiftyTwoWeekHigh: 12, fiftyTwoWeekLow: 8, longName: "A Fund" },
        timestamp: closes.map(([d]) => at(d)),
        events: { dividends: Object.fromEntries(dividends.map(([d, amount]) => [at(d), { date: at(d), amount }])) },
        indicators: { quote: [{ close: closes.map(([, c]) => c) }] },
      },
    ],
  },
});

const fetched = vi.fn();
let charts: Record<string, unknown> = {};
let quotes: object[] = [];
beforeEach(() => {
  fetched.mockReset();
  charts = {};
  vi.stubGlobal("fetch", async (url: string) => {
    fetched(url);
    const { pathname } = new URL(url);
    const said = pathname.endsWith("/search") ? { quotes } : charts[decodeURIComponent(pathname.split("/").at(-1)!)];
    return new Response(JSON.stringify(said ?? {}), { status: said ? 200 : 404 });
  });
});
afterEach(() => vi.unstubAllGlobals());

const days = (price: number): [string, number][] => [["2026-06-01", price], ["2026-06-02", price], ["2026-06-03", price * 1.01]];

it("picks the listing whose currency and price agree with the broker", async () => {
  quotes = [
    { symbol: "ABC.SW", quoteType: "ETF" },
    { symbol: "ABC", quoteType: "EQUITY" },
    { symbol: "ABC.L", quoteType: "ETF", exchDisp: "London" },
    { symbol: "ABCD", quoteType: "ETF" },
    { symbol: "ABC260619C00100000", quoteType: "OPTION" },
  ];
  charts = { "ABC.SW": chart("CHF", days(10)), ABC: chart("USD", days(55)), "ABC.L": chart("USD", days(10), [["2026-06-02", 0.2]]) };
  const found = await findListing({ symbol: "ABC", currency: "USD", day: "2026-06-02", price: 10.1 });
  expect(found).toMatchObject({ yahoo: "ABC.L", kind: "ETF", exchange: "London", name: "A Fund", dividends: [["2026-06-02", 0.2]] });
  // Nothing but the symbol goes out.
  expect(fetched.mock.calls.flat().join(" ")).not.toMatch(/10\.1|2026-06/);
  expect(await findListing({ symbol: "ABC", currency: "USD", day: "2026-06-02", price: 20 })).toBeNull();
  expect(await findListing({ symbol: "NONE", currency: "USD", day: "2026-06-02", price: 20 })).toBeNull();
});

it("turns pence into pounds, and leaves out days without a close", async () => {
  quotes = [{ symbol: "ABC.L", quoteType: "EQUITY" }];
  charts = { "ABC.L": chart("GBp", [["2026-06-01", 200], ["2026-06-02", null], ["2026-06-03", 210]], [["2026-06-01", 5]]) };
  const found = await findListing({ symbol: "ABC", currency: "GBP", day: "2026-06-02", price: 2 });
  expect(found).toMatchObject({ price: 2.1, high: 0.12, closes: [["2026-06-01", 2], ["2026-06-03", 2.1]], dividends: [["2026-06-01", 0.05]] });
});

it("writes a symbol the way Yahoo does", () => {
  expect([baseOf("BRK B", "USD"), baseOf("700", "HKD"), baseOf("D05", "SGD")]).toEqual(["BRK-B", "0700", "D05"]);
});

it("keeps what only the search says when prices are read again", async () => {
  charts = { "ABC.L": chart("USD", days(11)) };
  const old = { yahoo: "ABC.L", kind: "ETF", exchange: "London", sector: "Technology", industry: null } as never;
  expect(await refreshListing(old)).toMatchObject({ yahoo: "ABC.L", kind: "ETF", exchange: "London", sector: "Technology" });
  expect(fetched.mock.calls.flat().join(" ")).not.toContain("search");
});

it("says how far apart two prices for a day are", () => {
  const closes: Close[] = [["2026-06-01", 100], ["2026-06-05", 100]];
  expect(check(closes, "2026-06-05", 100.2)?.agrees).toBe("yes");
  expect(check(closes, "2026-06-07", 97)).toMatchObject({ agrees: "nearly", price: 100, day: "2026-06-07" });
  expect(check(closes, "2026-06-05", 50)?.agrees).toBe("no");
  // Too long ago to compare.
  expect(check(closes, "2026-07-01", 100)).toBeNull();
});

it("works out changes only for periods it has prices for", () => {
  const closes: Close[] = [["2025-06-04", 50], ["2026-05-02", 80], ["2026-06-01", 100]];
  expect(moves({ closes, price: 100 }, "2026-06-01")).toEqual([{ label: "1 month", share: 0.25 }, { label: "1 year", share: 1 }]);
  expect(moves({ closes: [["2026-05-28", 90]], price: 100 }, "2026-06-01")).toEqual([]);
});

it("adds up a year of dividends, and places a price in its year", () => {
  expect(yearOfDividends({ dividends: [["2025-01-01", 9], ["2025-12-01", 1], ["2026-05-01", 1]], price: 50 }, "2026-06-01")).toEqual({ paid: 2, share: 0.04 });
  expect(placeInYear({ low: 8, high: 12, price: 9 })).toBe(25);
  expect(placeInYear({ low: 8, high: 12, price: 13 })).toBe(100);
  expect(placeInYear({ low: null, high: 12, price: 9 })).toBeNull();
});
