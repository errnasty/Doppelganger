import { describe, expect, it } from "vitest";
import type { Bill } from "./bills";
import type { Kind, Payment } from "./insights";
import { waysToSave } from "./saving";

const months = ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];
let n = 0;
const paid = (month: string, amount: number, categoryId: string | null = "food", merchant = "Shop", kind: Kind = "expense"): Payment => ({
  id: String(++n), day: `${month}-10`, amount, merchant, categoryId, kind,
});
const each = (amounts: number[], ...rest: [string?, string?]) => amounts.map((a, i) => paid(months[i], -a, ...rest));
const bill = (merchant: string, amount: number, more: Partial<Bill> = {}): Bill => ({
  merchant, amount, every: "month", varies: false, last: "2026-11-10", next: "2026-12-10", was: null, ...more,
});
const ways = (payments: Payment[], { budget = null as number | null, bills = [] as Bill[], of = months } = {}) =>
  waysToSave({
    months: of,
    payments,
    categories: [{ id: "food", name: "Food", budget }, { id: "fun", name: "Fun", budget: null }],
    bills,
    isBill: (p) => bills.some((b) => b.merchant === p.merchant),
  });

describe("where to save", () => {
  it("aims for someone's own better months", () => {
    const [food] = ways(each([400, 300, 420, 410, 320, 430])).cuts;
    // The two best of six came to 310, against a middle one of 405.
    expect(food).toMatchObject({ name: "Food", usual: 405, target: 310, saves: 95, best: { months: ["2026-07", "2026-10"], spent: 310 }, set: false });
  });

  it("knows when the budget is already there", () => {
    const months = each([400, 300, 420, 410, 320, 430]);
    expect(ways(months, { budget: 310 }).cuts[0].set).toBe(true);
    expect(ways(months, { budget: 350 }).cuts[0].set).toBe(false);
  });

  it("leaves alone what hardly changes, what's bought now and then, and too short a past", () => {
    expect(ways(each([400, 395, 405, 400, 398, 402])).cuts).toEqual([]);
    expect(ways(each([0, 600, 0, 0, 200, 0])).cuts).toEqual([]);
    expect(ways(each([400, 300]), { of: months.slice(0, 2) }).cuts).toEqual([]);
    // Pennies beside everything else.
    expect(ways([...each([4000, 4000, 4000, 4000, 4000, 4000]), ...each([20, 9, 20, 20, 9, 20], "fun")]).cuts).toEqual([]);
  });

  it("doesn't promise what a bill will take anyway", () => {
    const plan = bill("Film Club", 100);
    const [fun] = ways([...each([100, 100, 100, 100, 100, 100], "fun", "Film Club"), ...each([200, 100, 200, 200, 100, 200], "fun")], { bills: [plan] }).cuts;
    expect(fun).toMatchObject({ usual: 300, target: 200, saves: 100, best: { spent: 200 } });
    expect(fun.places.map((p) => p.merchant)).toEqual(["Shop"]);
  });

  it("says where it goes, and what once less a week keeps", () => {
    const coffee = months.flatMap((m, i) => Array.from({ length: i % 2 ? 8 : 16 }, () => paid(m, -6, "food", "Café")));
    const [food] = ways([...coffee, ...each([30, 30, 30, 30, 30, 30], "food", "Bistro")]).cuts;
    expect(food.places).toEqual([
      { merchant: "Café", times: 12, each: 6, onceLess: 26 },
      { merchant: "Bistro", times: 1, each: 30, onceLess: null },
    ]);
  });
});

describe("what's kept", () => {
  it("is what came in less what went out and was given, once an income is known", () => {
    const pay = months.map((m) => paid(m, 1000, "pay", "Work", "income"));
    const spent = each([700, 700, 1200, 700, 700, 700]);
    expect(ways(spent).kept).toBeNull();
    const kept = ways([...pay, ...spent, paid("2026-06", -100, "tithe", "Church", "giving"), paid("2026-07", -500, "move", "Savings", "transfer"), paid("2026-08", -50, null, "?", undefined)]).kept!;
    expect(kept.map((m) => m.amount)).toEqual([200, 300, -250, 300, 300, 300]);
  });
});

describe("bills to look at", () => {
  it("lists the ones someone could cancel, dearest first", () => {
    const spending = each([1000, 1000, 1000, 1000, 1000, 1000]);
    const { bills } = ways(spending, { bills: [bill("Film Club", 14), bill("Rent", 600), bill("Power", 80, { varies: true }), bill("Domain", 240, { every: "year" })] });
    expect(bills.map((b) => [b.merchant, b.aMonth])).toEqual([["Domain", 20], ["Film Club", 14]]);
  });
});
