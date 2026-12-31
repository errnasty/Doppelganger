import { describe, expect, it } from "vitest";
import {
  byDay,
  daily,
  expectedDividends,
  guessType,
  inIndex,
  largestFall,
  lastYear,
  levelsOn,
  movers,
  placeDeposits,
  rateWhenBought,
  returns,
  sales,
  slices,
  type SoldTrade,
} from "./portfolio";

const day = (n: number) => `2026-03-${String(n).padStart(2, "0")}`;
const series = (...values: number[]) => values.map((value, i) => ({ day: day(i + 1), value }));

describe("return", () => {
  it("leaves out money put in and taken out", () => {
    // Up 10%, then 1,000 put in on a flat day, then down 5%, then 500 taken out on a flat day.
    const values = series(1000, 1100, 2100, 1995, 1495);
    const moved = new Map([[day(3), 1000], [day(5), -500]]);
    const r = returns(values, moved);
    expect(r[1].value).toBeCloseTo(0.1);
    expect(r[2].value).toBeCloseTo(0.1);
    expect(r[3].value).toBeCloseTo(0.045);
    expect(r[4].value).toBeCloseTo(0.045);
  });

  it("starts from nothing without dividing by it", () => {
    expect(returns(series(0, 500, 550), new Map([[day(2), 500]])).map((p) => Number(p.value.toFixed(4)))).toEqual([0, 0, 0.1]);
    expect(returns(series(0, 0, 0), new Map()).at(-1)!.value).toBe(0);
  });

  it("counts a deposit on the day the value shows it, whatever day it is dated", () => {
    const reported = [
      { day: day(6), value: 10_000 },
      { day: day(9), value: 10_050 },
      { day: day(10), value: 15_080 },
      { day: day(11), value: 15_100 },
    ];
    // Dated on a Saturday, and again a day too late.
    for (const on of [7, 9, 11]) expect(placeDeposits(reported, [{ day: day(on), amount: 5000 }]), String(on)).toEqual([{ day: day(10), amount: 5000 }]);
    // In the first report already, or not in any yet.
    expect(placeDeposits(reported, [{ day: day(6), amount: 5000 }, { day: day(20), amount: 5000 }])).toEqual([]);
    // Too small to tell from the market: the next report after it.
    expect(placeDeposits(reported, [{ day: day(7), amount: 20 }])).toEqual([{ day: day(9), amount: 20 }]);
  });

  it("puts two deposits close together on their own days", () => {
    const reported = series(1000, 1500, 2100, 2105);
    expect(byDay(placeDeposits(reported, [{ day: day(2), amount: 500 }, { day: day(2), amount: 600 }]))).toEqual(new Map([[day(2), 500], [day(3), 600]]));
  });

  it("finds the largest fall from a high point", () => {
    const f = largestFall(series(0, 0.2, 0.08, 0.3, 0.2, 0.25))!;
    expect(f).toMatchObject({ from: day(2), to: day(3) });
    expect(f.share).toBeCloseTo(-0.1);
    expect(largestFall(series(0, 0.1, 0.2))).toBeNull();
  });
});

describe("the index", () => {
  it("is worth what the same money would be on the same days", () => {
    // Doubles, 100 goes in, then it halves.
    expect(inIndex(series(100, 100, 100), new Map([[day(2), 100]]), [10, 20, 10])).toBe(150);
  });
  it("takes the last trading day's level, and gives up when there is none", () => {
    expect(levelsOn([day(6), day(7), day(8), day(9)], [[day(6), 5], [day(9), 6]])).toEqual([5, 5, 5, 6]);
    expect(levelsOn([day(1)], [[day(20), 5]])).toBeNull();
    expect(levelsOn([day(28)], [[day(2), 5]])).toBeNull();
    expect(levelsOn([day(1)], [])).toBeNull();
  });
});

const trade = (t: Partial<SoldTrade>): SoldTrade => ({
  id: "1", accountId: "a", day: day(1), symbol: "WRLD", name: "World", currency: "USD", side: "buy", quantity: 10, price: 100, fee: 0, realised: null, ...t,
});

describe("sales", () => {
  it("are measured against the average paid by then, with fees", () => {
    const all = [
      trade({ fee: 2 }),
      trade({ id: "2", day: day(2), price: 120, fee: 2 }),
      trade({ id: "3", day: day(3), side: "sell", quantity: 5, price: 130, fee: 1 }),
      // Bought later, so it has no part in the sale before it.
      trade({ id: "4", day: day(4), price: 500 }),
    ];
    const [s] = sales(all);
    expect(s).toMatchObject({ id: "a:3", quantity: 5 });
    expect(s.gain).toBeCloseTo(5 * 130 - 1 - 5 * 110.2);
  });
  it("take the broker's word first, and say nothing when the purchase isn't known", () => {
    expect(sales([trade({ side: "sell", realised: -12 })])[0].gain).toBe(-12);
    expect(sales([trade({ side: "sell" })])[0].gain).toBeNull();
    const option = "SPY   261218C00700000";
    expect(sales([trade({ symbol: option }), trade({ id: "2", symbol: option, day: day(2), side: "sell" })])[0].gain).toBeNull();
  });
  it("add up an order that filled in parts", () => {
    expect(daily([trade({ quantity: 1, price: 10 }), trade({ id: "2", quantity: 3, price: 12 }), trade({ id: "3", day: day(2) })])).toMatchObject([
      { quantity: 4, price: 11.5 },
      { quantity: 10, price: 100 },
    ]);
  });
});

describe("exchange rates", () => {
  const rate = (d: string) => ({ [day(1)]: 1.4, [day(2)]: 1.2 })[d] ?? null;
  it("average by what was paid at each", () => {
    expect(rateWhenBought([trade({}), trade({ day: day(2), price: 300 })], 20, rate)).toBeCloseTo((1000 * 1.4 + 3000 * 1.2) / 4000);
    // Selling doesn't change what the rest was paid for at.
    expect(rateWhenBought([trade({}), trade({ day: day(3), side: "sell", quantity: 4 })], 6, rate)).toBeCloseTo(1.4);
  });
  it("aren't guessed", () => {
    expect(rateWhenBought([trade({})], 12, rate)).toBeNull();
    expect(rateWhenBought([trade({ day: day(9) })], 10, rate)).toBeNull();
    expect(rateWhenBought([], 0, rate)).toBeNull();
  });
});

describe("dividends", () => {
  it("are expected again a year later", () => {
    const e = expectedDividends(
      [{ symbol: "WRLD", quantity: 10, rate: 1.3, dividends: [["2025-01-10", 9], ["2025-06-10", 1], ["2026-01-12", 2]] }],
      "2026-03-01",
    );
    expect(e.year).toBeCloseTo(39);
    expect(e.next).toEqual({ symbol: "WRLD", month: "2026-06", amount: 13 });
    expect(expectedDividends([], "2026-03-01")).toEqual({ year: 0, next: null });
  });
  it("fall in the last twelve months, across the new year", () => {
    const m = lastYear([{ day: "2026-02-03", amount: 5 }, { day: "2025-12-30", amount: 2 }, { day: "2025-02-01", amount: 9 }], "2026-02-10");
    expect(m).toHaveLength(12);
    expect([m[0].month, m.at(-1)!.month]).toEqual(["2025-03", "2026-02"]);
    expect(m.filter((x) => x.amount).map((x) => [x.month, x.amount])).toEqual([["2025-12", 2], ["2026-02", 5]]);
  });
});

describe("allocation", () => {
  it("guesses the type from the names and the sector", () => {
    expect(guessType("MADE UP GOLD SHARES")).toBe("Commodities");
    expect(guessType("MADE UP COMMER", "Real Estate")).toBe("Property");
    expect(guessType("Diversified Commodity Strategy")).toBe("Commodities");
    expect(guessType("Global Aggregate Bond")).toBe("Bonds");
    expect(guessType("Goldman Someone", null)).toBe("Shares");
  });
  it("adds up by type with targets, and shows what is aimed for but not held", () => {
    const parts = [
      { type: "Shares" as const, currency: "USD", name: "WRLD", value: 60 },
      { type: "Shares" as const, currency: "EUR", name: "HLTH", value: 20 },
      { type: "Cash" as const, currency: "SGD", name: "Cash", value: 20 },
    ];
    expect(slices(parts, "type", { Shares: 70, Bonds: 30 })).toEqual([
      { name: "Shares", value: 80, share: 0.8, target: 70 },
      { name: "Cash", value: 20, share: 0.2, target: 0 },
      { name: "Bonds", value: 0, share: 0, target: 30 },
    ]);
    expect(slices(parts, "currency").map((s) => s.name)).toEqual(["USD", "EUR", "SGD"]);
    expect(slices(parts, "type")[0]).not.toHaveProperty("target");
    expect(slices([], "name")).toEqual([]);
  });
});

it("finds what moved most at the last close, among what the newest report has", () => {
  const at = (id: string, day: string, price: number) => ({ id, symbol: id.toUpperCase(), day, price });
  expect(movers([at("a", "2026-12-28", 100), at("a", "2026-12-29", 101), at("b", "2026-12-29", 48), at("b", "2026-12-28", 50), at("b", "2026-12-25", 10), at("gone", "2026-12-20", 1), at("gone", "2026-12-21", 9), at("new", "2026-12-29", 5)])).toEqual([
    { id: "b", symbol: "B", day: "2026-12-29", change: 48 / 50 - 1 },
    { id: "a", symbol: "A", day: "2026-12-29", change: 101 / 100 - 1 },
  ]);
  expect(movers([])).toEqual([]);
});
