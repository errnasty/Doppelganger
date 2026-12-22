import { describe, expect, it } from "vitest";
import { costFromTrades, heldSince, isAbout, priceHistory, type HoldingTrade } from "./holding";

const trade = (day: string, side: "buy" | "sell", quantity: number, price: number): HoldingTrade => ({ day, side, quantity, price });

describe("one holding's history", () => {
  it("joins what was traded to what was reported, one point a day", () => {
    const points = priceHistory(
      [{ day: "2026-05-04", price: 150 }, { day: "2026-05-05", price: 152 }],
      [trade("2026-05-04", "buy", 1, 149), trade("2026-04-01", "buy", 1, 140), trade("2026-04-01", "buy", 3, 144)],
      "USD",
    );
    expect(points.map((p) => [p.date, p.value, p.label, p.marked])).toEqual([
      ["2026-04-01", 143, "US$143.00, bought 4", true],
      ["2026-05-04", 150, "US$150.00, bought 1", true],
      ["2026-05-05", 152, "US$152.00", false],
    ]);
  });

  it("knows since when it has been held, starting again after selling out", () => {
    const all = [trade("2026-05-01", "buy", 2, 1), trade("2026-03-01", "sell", 5, 1), trade("2026-01-01", "buy", 5, 1)];
    expect(heldSince(all, 2)).toBe("2026-05-01");
    expect(heldSince(all.slice(1), 5)).toBeNull();
    // Ten are held but only two were seen bought: the first purchase is older than the report.
    expect(heldSince([trade("2026-05-01", "buy", 2, 1)], 10)).toBeNull();
    expect(heldSince([], 10)).toBeNull();
  });

  it("works out the cost from trades that add up", () => {
    const paid = (t: HoldingTrade, fee = 0) => ({ ...t, fee });
    const bought = [paid(trade("2026-01-01", "buy", 10, 5), 2), paid(trade("2026-02-01", "buy", 10, 7), 2)];
    expect(costFromTrades(bought, 20, 1)).toBe(124);
    // A sale takes away the average paid, not the price it sold at; same-day order doesn't matter.
    expect(costFromTrades([paid(trade("2026-02-01", "sell", 5, 100), 1), ...bought], 15, 1)).toBeCloseTo(93);
    expect(costFromTrades([paid(trade("2026-01-01", "buy", 1, 3))], 1, 100)).toBe(300);
    // Older purchases are missing: no answer is better than a wrong one.
    expect(costFromTrades(bought, 38, 1)).toBeNull();
    expect(costFromTrades([paid(trade("2025-12-01", "sell", 5, 6)), ...bought], 20, 1)).toBeNull();
    expect(costFromTrades([], 5, 1)).toBeNull();
    // What was held before them may be known from elsewhere.
    expect(costFromTrades(bought, 38, 1, { held: 18, cost: 176 })).toBe(300);
    expect(costFromTrades([], 5, 1, { held: 5, cost: 20 })).toBe(20);
    expect(costFromTrades([], 10, 1, { held: 5, cost: 20 })).toBeNull();
  });

  it("tells whose dividend it was", () => {
    expect(isAbout("VWRA(IE00BK5BQT80) CASH DIVIDEND USD 0.5 PER SHARE", "VWRA")).toBe(true);
    expect(isAbout("O(US7561091049) Cash Dividend USD 0.26 per Share - US Tax", "O")).toBe(true);
    expect(isAbout("ON(US6821891057) Cash Dividend", "O")).toBe(false);
    expect(isAbout("Dividends", "D")).toBe(false);
  });
});
