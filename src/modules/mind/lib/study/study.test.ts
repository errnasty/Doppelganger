import { describe, it, expect } from "vitest";
import { dayKey } from "./day-key";
import { buildMonthGrid, localKey } from "./calendar";

const D = (s: string) => new Date(`${s}T12:00:00Z`);

it("dayKey is UTC YYYY-MM-DD", () => {
  expect(dayKey(D("2026-06-06"))).toBe("2026-06-06");
});

describe("buildMonthGrid", () => {
  it("is 6 weeks of 7 days", () => {
    const g = buildMonthGrid(2026, 5, D("2026-06-06"));
    expect(g).toHaveLength(6);
    expect(g.every((w) => w.length === 7)).toBe(true);
  });

  it("starts on a Monday and contains the 1st in-month", () => {
    const g = buildMonthGrid(2026, 5, D("2026-06-06"));
    expect(g[0][0].date.getDay()).toBe(1);
    const flat = g.flat();
    const first = flat.find((d) => d.inMonth && d.date.getDate() === 1)!;
    expect(first.inMonth).toBe(true);
  });

  it("marks today", () => {
    const g = buildMonthGrid(2026, 5, D("2026-06-06"));
    const today = g.flat().find((d) => d.isToday);
    expect(today?.key).toBe(localKey(D("2026-06-06")));
  });
});
