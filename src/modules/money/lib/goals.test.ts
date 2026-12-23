import { expect, it } from "vitest";
import { paceOf } from "./goals";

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
