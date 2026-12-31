import { expect, it } from "vitest";
import { paceOf, shareOut } from "./goals";

const TODAY = "2026-12-23";
const goal = (over: Partial<Parameters<typeof paceOf>[0]>) => paceOf({ target: 6000, saved: 1500, due: null, ...over }, TODAY);

it("says how far along a goal is", () => {
  expect(goal({})).toEqual({ percent: 25, left: 4500, aMonth: null, late: false });
  expect(goal({ saved: 5999 }).percent).toBe(99);
  expect(goal({ saved: 6400 })).toEqual({ percent: 100, left: 0, aMonth: null, late: false });
  // An account that went below zero.
  expect(goal({ saved: -40 })).toMatchObject({ percent: 0, left: 6040 });
});

it("spreads what's left over the months to go", () => {
  expect(Math.round(goal({ due: "2027-12-23" }).aMonth!)).toBe(375);
  // Due next week, the whole of it is wanted now.
  expect(goal({ due: "2026-12-30" }).aMonth).toBe(4500);
  expect(goal({ due: TODAY })).toMatchObject({ aMonth: 4500, late: false });
});

it("doesn't ask for a monthly amount once the day has passed, or it's done", () => {
  expect(goal({ due: "2026-12-01" })).toMatchObject({ aMonth: null, late: true });
  expect(goal({ due: "2026-12-01", saved: 6000 })).toMatchObject({ late: false, left: 0 });
});

it("shares an account between its goals, the one due first filling first", () => {
  const g = (name: string, target: number, due: string | null, accountId: string | null = "a") => ({ name, target, due, accountId, saved: 7 });
  const share = (held: number, ...goals: ReturnType<typeof g>[]) => shareOut(goals, () => held).map((x) => x.saved);
  expect(share(500, g("one", 300, null))).toEqual([500]);
  expect(share(-40, g("one", 300, null))).toEqual([0]);
  expect(share(500, g("late", 900, null), g("soon", 300, "2027-01-01"), g("by hand", 5, null, null))).toEqual([200, 300, 7]);
  expect(share(100, g("soon", 300, "2027-01-01"), g("late", 900, "2027-02-01"))).toEqual([100, 0]);
  // What's over goes with the last, never lost.
  expect(share(2000, g("soon", 300, "2027-01-01"), g("late", 900, "2027-02-01"))).toEqual([300, 1700]);
});
