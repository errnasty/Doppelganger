import { describe, expect, it } from "vitest";
import { insightsFor, periodLabel, periodOf, type Kind, type Payment } from "./insights";

let n = 0;
const pay = (day: string, amount: number, merchant = "Shop", categoryId: string | null = "food", kind: Kind = "expense"): Payment => ({
  id: String(n++),
  day,
  amount,
  merchant,
  categoryId,
  kind: categoryId === null ? undefined : kind,
});

describe("periods", () => {
  it("starts weeks on Monday, and moves by whole stretches", () => {
    // 23 Dec 2026 is a Wednesday.
    expect(periodOf("week", "2026-12-23")).toEqual({ by: "week", from: "2026-12-21", to: "2026-12-27" });
    expect(periodOf("week", "2026-12-27").from).toBe("2026-12-21");
    expect(periodOf("week", "2026-12-21", -1)).toMatchObject({ from: "2026-12-14", to: "2026-12-20" });
    expect(periodOf("month", "2026-12-23")).toMatchObject({ from: "2026-12-01", to: "2026-12-31" });
    expect(periodOf("month", "2027-01-31", 1)).toMatchObject({ from: "2027-02-01", to: "2027-02-28" });
    expect(periodOf("quarter", "2026-12-23")).toMatchObject({ from: "2026-10-01", to: "2026-12-31" });
    expect(periodOf("quarter", "2026-02-03", -1)).toMatchObject({ from: "2025-10-01", to: "2025-12-31" });
    expect(periodOf("year", "2026-12-23", -1)).toMatchObject({ from: "2025-01-01", to: "2025-12-31" });
  });

  it("names them", () => {
    expect(["week", "month", "quarter", "year"].map((by) => periodLabel(periodOf(by as "week", "2026-12-23")))).toEqual([
      "21 Dec 2026 to 27 Dec 2026",
      "Dec 2026",
      "Oct to Dec 2026",
      "2026",
    ]);
  });
});

describe("insights", () => {
  const december = periodOf("month", "2026-12-10");

  it("compares half a month with the same half of the one before", () => {
    const r = insightsFor(
      december,
      [
        pay("2026-12-02", -30),
        pay("2026-12-09", -50, "Cinema", "fun"),
        pay("2026-11-10", -20),
        pay("2026-11-11", -500), // After the 10th, so not yet.
      ],
      "2026-12-10",
      "2026-10-01",
    );
    expect(r).toMatchObject({ spent: 80, before: 20, days: 10, driver: { id: "fun", change: 50 } });
    expect(r.slices).toHaveLength(10);
    expect(r.categories).toEqual([
      { id: "fun", spent: 50, before: 0 },
      { id: "food", spent: 30, before: 20 },
    ]);
  });

  it("compares a finished month with the whole of the one before, though it was shorter", () => {
    const r = insightsFor(december, [pay("2026-12-31", -10), pay("2026-11-30", -25)], "2027-01-05", "2026-01-01");
    expect(r).toMatchObject({ spent: 10, before: 25, days: 31, driver: { id: "food", change: -15 } });
  });

  it("compares with nothing when the records start later", () => {
    const r = insightsFor(december, [pay("2026-12-02", -30), pay("2026-11-20", -20)], "2026-12-31", "2026-11-20");
    expect(r).toMatchObject({ spent: 30, before: null, driver: null });
    expect(r.categories[0].before).toBeNull();
  });

  it("keeps transfers out, giving and income apart, and lets a refund lower spending", () => {
    const r = insightsFor(
      december,
      [
        pay("2026-12-01", -100),
        pay("2026-12-03", 40),
        pay("2026-12-04", -900, "To savings", "move", "transfer"),
        pay("2026-12-05", -250, "Church", "tithes", "giving"),
        pay("2026-12-06", 3000, "Work", "salary", "income"),
        pay("2026-12-07", -12, "Stall", null),
        pay("2026-12-08", 5, "A friend", null),
      ],
      "2026-12-31",
      "2026-12-01",
    );
    expect(r).toMatchObject({ spent: 72, given: 250, into: 3005 });
    expect(r.categories.map((c) => [c.id, c.spent])).toEqual([["food", 60], [null, 12]]);
    expect(r.flow!.ins.map((n) => [n.id, n.amount])).toEqual([["salary", 3000], [null, 5]]);
    expect(r.flow!.outs.map((n) => [n.id ?? n.key, n.amount])).toEqual([["tithes", 250], ["food", 60], ["out-null", 12], ["left", 2683]]);
    expect(r.places).toEqual([
      { merchant: "Shop", spent: 60, count: 1 },
      { merchant: "Stall", spent: 12, count: 1 },
    ]);
    expect(r.largest.map((p) => p.amount)).toEqual([-100, -12]);
  });

  it("divides a quarter by week and a year by month, leaving nothing out", () => {
    const payments = ["2026-10-01", "2026-10-04", "2026-10-05", "2026-11-30", "2026-12-23"].map((d) => pay(d, -1));
    const quarter = insightsFor(periodOf("quarter", "2026-12-23"), payments, "2026-12-23", null);
    expect(quarter.slices[0]).toEqual({ from: "2026-10-01", to: "2026-10-04", spent: 2, bills: 0 });
    expect(quarter.slices[1]).toEqual({ from: "2026-10-05", to: "2026-10-11", spent: 1, bills: 0 });
    expect(quarter.slices.at(-1)!.to).toBe("2026-12-23");
    expect(quarter.slices.reduce((a, s) => a + s.spent, 0)).toBe(5);
    const year = insightsFor(periodOf("year", "2026-12-23"), payments, "2026-12-23", null);
    expect(year.slices.map((s) => s.spent)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 1, 1]);
  });

  it("says what a usual week looks like without one big bill deciding it", () => {
    const saturdays = ["2026-12-05", "2026-12-12", "2026-12-19", "2026-12-26"].map((d) => pay(d, -40));
    const rent = pay("2026-12-01", -1500, "Rent", "home");
    const r = insightsFor(december, [...saturdays, rent], "2026-12-31", null);
    expect(r.weekdays).toEqual([0, 0, 0, 0, 0, 40, 0]);
    // Two weeks in, there are too few of each day to say.
    expect(insightsFor(december, [...saturdays, rent], "2026-12-14", null).weekdays).toBeNull();
  });

  it("keeps regular bills apart within a day, and in the total", () => {
    const payments = [pay("2026-12-01", -1500, "Rent", "home"), pay("2026-12-01", -20), pay("2026-12-02", -10)];
    const r = insightsFor(december, payments, "2026-12-31", null, (p) => p.merchant === "Rent");
    expect(r.slices[0]).toMatchObject({ spent: 1520, bills: 1500 });
    expect([r.spent, r.bills]).toEqual([1530, 1500]);
  });

  it("has nothing to say about nothing", () => {
    // Records that start part-way: the average is over the days there are.
    expect(insightsFor(december, [pay("2026-12-05", -40)], "2026-12-14", "2026-12-05").days).toBe(10);
    expect(insightsFor(december, [], "2026-12-10", null)).toMatchObject({ spent: 0, before: null, categories: [], places: [], weekdays: null });
  });
});
