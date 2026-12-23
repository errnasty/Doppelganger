import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/days";
import { findBills, monthly, type Paid } from "./bills";

const TODAY = "2026-12-23";
const paid = (merchant: string, ...list: [day: string, amount: number][]): Paid[] =>
  list.map(([day, amount]) => ({ day, amount, merchant, accountId: "a" }));
const each = (merchant: string, days: string[], amount: number) => paid(merchant, ...days.map((d) => [d, amount] as [string, number]));
const find = (...lists: Paid[][]) => findBills(lists.flat(), TODAY);

describe("regular bills", () => {
  it("finds what comes on the same date each month, and when it's due", () => {
    expect(find(each("Cloudline", ["2026-10-08", "2026-11-08", "2026-12-08"], 25))).toEqual([
      { merchant: "Cloudline", every: "month", amount: 25, varies: false, last: "2026-12-08", next: "2027-01-08", was: null },
    ]);
    // A 30-day plan moves through the month.
    expect(find(each("Pay as you go", ["2026-09-29", "2026-10-29", "2026-11-28"], 9.9))).toHaveLength(1);
    // The 31st is the 30th in a shorter month.
    expect(findBills(each("Rent", ["2026-08-31", "2026-09-30", "2026-10-31"], 900), "2026-11-02")[0].next).toBe("2026-11-30");
  });

  it("isn't taken in by a place someone just goes to", () => {
    expect(find(each("Noodle Corner", ["2026-11-03", "2026-11-12", "2026-11-30", "2026-12-14"], 9.8))).toEqual([]);
    // About monthly, but never on the same date.
    expect(find(each("Barber", ["2026-09-18", "2026-10-16", "2026-11-12", "2026-12-14"], 15))).toEqual([]);
    expect(find(each("Twice so far", ["2026-11-08", "2026-12-08"], 25))).toEqual([]);
    expect(find(paid("Barber", ["2026-09-18", 15], ["2026-10-16", 15], ["2026-11-12", 15], ["2026-12-14", 18]))).toEqual([]);
    expect(find(paid("Anything goes", ["2026-10-08", 12], ["2026-11-08", 90], ["2026-12-08", 31]))).toEqual([]);
  });

  it("says when a price went up, but not when a rate moved", () => {
    const [bill] = find(paid("Songs", ["2026-09-13", 10.98], ["2026-10-13", 10.98], ["2026-11-13", 12.98], ["2026-12-13", 12.98]));
    expect(bill).toMatchObject({ amount: 12.98, was: { amount: 10.98, until: "2026-11-13" } });
    expect(find(paid("Abroad", ["2026-10-13", 13.4], ["2026-11-13", 13.6], ["2026-12-13", 13.5]))[0].was).toBeNull();
  });

  it("averages a bill that varies, once there are enough", () => {
    const power = paid("Bright Energy", ["2026-09-05", 80], ["2026-10-05", 96], ["2026-11-06", 71], ["2026-12-05", 88]);
    expect(find(power)[0]).toMatchObject({ varies: true, amount: 85, was: null });
    expect(find(power.slice(1))).toEqual([]);
  });

  it("tells two plans with one company apart", () => {
    const bills = find(each("Appy", ["2026-10-03", "2026-11-03", "2026-12-03"], 3), each("Appy", ["2026-10-17", "2026-11-17", "2026-12-17"], 15));
    expect(bills.map((b) => [b.amount, b.next])).toEqual([[3, "2027-01-03"], [15, "2027-01-17"]]);
  });

  it("knows quarterly and yearly ones, and what they come to in a month", () => {
    const [cover, water] = find(each("Cover", ["2025-12-30", "2026-12-20"], 240), each("Water", ["2026-06-15", "2026-09-15", "2026-12-15"], 90)).sort((a, b) => a.merchant.localeCompare(b.merchant));
    expect([cover.every, monthly(cover)]).toEqual(["year", 20]);
    expect([water.every, monthly(water), water.next]).toEqual(["quarter", 30, "2027-03-15"]);
  });

  it("drops one that stopped, and waits for one that's late", () => {
    const gone = each("Old gym", ["2026-07-01", "2026-08-01", "2026-09-01"], 60);
    const other = each("Shop", ["2026-12-20"], 5);
    expect(find(gone, other)).toEqual([]);
    // Nothing is known after September here, so it may well go on.
    expect(find(gone)[0].next).toBe("2027-01-01");
    expect(find(each("Late", ["2026-09-19", "2026-10-19", "2026-11-19"], 30), other)[0].next).toBe("2026-12-19");
  });

  it("takes a place someone goes to every few days for what it is", () => {
    // Three prices that take turns, so that each comes round every 27 days.
    const prices = [9.5, 8.2, 11, 9.1, 10.4, 7.6, 12.3, 8.8, 6.9];
    const lunches = paid("Noodle Corner", ...Array.from({ length: 60 }, (_, i) => [addDays("2026-06-27", i * 3), prices[i % 9]] as [string, number]));
    expect(find(lunches)).toEqual([]);
    // A plan with a shop that also sells other things now and then is still found.
    expect(find(each("Corner Shop", ["2026-10-08", "2026-11-08", "2026-12-08"], 25), paid("Corner Shop", ["2026-10-19", 4], ["2026-11-27", 7]))).toHaveLength(1);
  });
});
