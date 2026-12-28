import { describe, expect, it } from "vitest";
import { nudge, roundUp, usualOf } from "./baseline";

describe("what a category usually costs", () => {
  it("is the middle month, whatever one odd month did", () => {
    expect(usualOf([380, 410, 395, 2400, 402])).toEqual({ amount: 402, occasional: false });
    expect(usualOf([100, 200])).toEqual({ amount: 150, occasional: false });
    expect(usualOf([90])).toEqual({ amount: 90, occasional: false });
  });
  it("is spread over the months for something paid now and then", () => {
    expect(usualOf([0, 0, 600, 0, 0, 0])).toEqual({ amount: 100, occasional: true });
  });
  it("counts a month of refunds as nothing, and says nothing without any spending", () => {
    expect(usualOf([-50, 100, 100])).toEqual({ amount: 100, occasional: false });
    expect(usualOf([0, -20])).toBeNull();
    expect(usualOf([])).toBeNull();
  });
});

describe("round budgets", () => {
  it("fit a usual month", () => {
    expect([12.4, 95, 388, 420, 1437, 5210].map(roundUp)).toEqual([15, 95, 390, 420, 1450, 5300]);
  });
  it("go up and down by a tap, back to where they were", () => {
    expect(nudge(420, true)).toBe(430);
    expect(nudge(423, true)).toBe(430);
    expect(nudge(423, false)).toBe(420);
    expect(nudge(100, false)).toBe(95);
    expect(nudge(95, true)).toBe(100);
    expect(nudge(1000, false)).toBe(990);
    expect(nudge(990, true)).toBe(1000);
    expect(nudge(3, false)).toBe(0);
    expect(nudge(0, false)).toBe(0);
    expect(nudge(0, true)).toBe(5);
  });
});
