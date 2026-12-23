import { describe, expect, it } from "vitest";
import { dailyGains, dailySpending } from "./daily";

const TODAY = "2026-12-22"; // ten days left in the month, today included
const FOOD = { id: "food", name: "Food", kind: "expense" as const, monthlyLimit: 300 };
const RENT = { id: "rent", name: "Rent", kind: "expense" as const, monthlyLimit: null };
const PAY = { id: "pay", name: "Salary", kind: "income" as const, monthlyLimit: null };
const MOVE = { id: "move", name: "Transfer", kind: "transfer" as const, monthlyLimit: null };
const GIVE = { id: "give", name: "Tithes", kind: "giving" as const, monthlyLimit: null };
const row = (day: string, categoryId: string | null, out: number, into = 0) => ({ day, categoryId, out, into });

describe("daily spending", () => {
  it("charts seven days of everything spent, and nothing else", () => {
    const { days } = dailySpending(
      [
        row("2026-12-15", "food", 99), // the day before the chart starts
        row("2026-12-16", "rent", 1000),
        row("2026-12-20", "food", 30, 10), // part of it came back
        row("2026-12-21", "pay", 0, 5000),
        row("2026-12-21", "move", 400),
        row("2026-12-21", "give", 300),
        row(TODAY, "food", 4.1),
        row(TODAY, null, 4.2, 50), // money in without a category isn't a refund
      ],
      [FOOD, RENT, PAY, MOVE, GIVE],
      TODAY,
    );
    expect(days.map((d) => d.spent)).toEqual([1000, 0, 0, 0, 20, 0, 8.3]);
    expect(days.at(-1)!.day).toBe(TODAY);
  });

  it("spreads what the budgets had left this morning over the days to go", () => {
    const rows = [
      row("2026-11-30", "food", 500), // last month
      row("2026-12-02", "food", 90),
      row("2026-12-05", null, 10), // not sorted yet, so it counts
      row("2026-12-06", "rent", 1000), // has no budget, so it doesn't
      row(TODAY, "food", 12),
    ];
    expect(dailySpending(rows, [FOOD, RENT], TODAY)).toMatchObject({ allowance: 20, left: 8, tight: [] });
    expect(dailySpending([...rows, row(TODAY, null, 15)], [FOOD, RENT], TODAY).left).toBe(-7);
  });

  it("has no allowance without budgets, and none left once they are used up", () => {
    expect(dailySpending([row(TODAY, "rent", 5)], [RENT], TODAY)).toMatchObject({ allowance: null, left: null });
    const over = dailySpending([row("2026-12-03", "food", 310), row(TODAY, "food", 5)], [FOOD], TODAY);
    expect(over).toMatchObject({ allowance: 0, left: -5, tight: [{ name: "Food", over: true }] });
  });

  it("points at a budget from nine tenths on", () => {
    const at = (spent: number) => dailySpending([row("2026-12-03", "food", spent)], [FOOD], TODAY).tight;
    expect(at(269)).toEqual([]);
    expect(at(270)).toEqual([{ name: "Food", over: false }]);
    expect(at(300)).toEqual([{ name: "Food", over: false }]);
  });

  it("lists the budgets with the fullest first", () => {
    const FUN = { id: "fun", name: "Fun", kind: "expense" as const, monthlyLimit: 40 };
    const rows = [row("2026-12-03", "food", 90), row("2026-12-04", "fun", 50), row("2026-12-05", "fun", 0, 5), row("2026-11-30", "fun", 99)];
    expect(dailySpending(rows, [FOOD, RENT, FUN], TODAY).budgets).toEqual([
      { id: "fun", name: "Fun", spent: 45, limit: 40 },
      { id: "food", name: "Food", spent: 90, limit: 300 },
    ]);
  });

  it("gives the whole of what's left to the last day of a month", () => {
    expect(dailySpending([row("2026-12-01", "food", 250)], [FOOD], "2026-12-31").allowance).toBe(50);
  });
});

describe("daily gains", () => {
  const mark = (day: string, value: number, accountId = "a") => ({ accountId, day, value });

  it("compares each report with the one before, across a weekend", () => {
    const gains = dailyGains([mark("2026-12-21", 1030), mark("2026-12-17", 1000), mark("2026-12-18", 980)], []);
    expect(gains).toEqual([
      { day: "2026-12-18", change: -20, share: -0.02 },
      { day: "2026-12-21", change: 50, share: 50 / 980 },
    ]);
  });

  it("doesn't call money put in a gain, nor money taken out a loss", () => {
    const deposits = [
      { accountId: "a", day: "2026-12-19", amount: 500 }, // a Saturday: shows in Monday's report
      { accountId: "a", day: "2026-12-22", amount: -200 },
      { accountId: "a", day: "2026-12-17", amount: 1000 }, // already in the first report
    ];
    const gains = dailyGains([mark("2026-12-18", 1000), mark("2026-12-21", 1510), mark("2026-12-22", 1300)], deposits);
    expect(gains.map((g) => g.change)).toEqual([10, -10]);
  });

  it("adds accounts up, and a new account isn't a gain", () => {
    const gains = dailyGains(
      [mark("2026-12-18", 100), mark("2026-12-21", 110), mark("2026-12-21", 9000, "b"), mark("2026-12-22", 105), mark("2026-12-22", 9100, "b")],
      [],
    );
    expect(gains.map((g) => g.change)).toEqual([10, 95]);
  });

  it("needs two reports, and copes with an empty account", () => {
    expect(dailyGains([mark("2026-12-21", 100)], [])).toEqual([]);
    expect(dailyGains([mark("2026-12-21", 0), mark("2026-12-22", 5)], [])[0]).toMatchObject({ change: 5, share: null });
  });
});
