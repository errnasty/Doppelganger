import { describe, expect, it } from "vitest";
import { clock } from "@/lib/clock";
import { niceTicks, paceTicks } from "./scale";

describe("niceTicks", () => {
  it("covers the range with round numbers", () => {
    expect(niceTicks(3, 97)).toEqual([0, 50, 100]);
    expect(niceTicks(48.2, 51.9)).toEqual([48, 50, 52]);
    expect(niceTicks(-500, 1500)).toEqual([-1000, 0, 1000, 2000]);
  });
  it("survives a flat or empty series", () => {
    const flat = niceTicks(42, 42);
    expect(flat[0]).toBeLessThan(42);
    expect(flat.at(-1)).toBeGreaterThan(42);
    expect(niceTicks(Infinity, -Infinity)).toEqual([]);
  });
  it("has no floating-point tails", () => {
    for (const t of niceTicks(0.1, 0.7)) expect(String(t).length).toBeLessThan(5);
  });
});

describe("paceTicks", () => {
  it("steps by whole minutes and halves of them", () => {
    expect(paceTicks(281, 342).map(clock)).toEqual(["4:30", "5:00", "5:30", "6:00"]);
    expect(paceTicks(300, 300).map(clock)).toEqual(["5:00", "5:05"]);
    expect(paceTicks(Infinity, -Infinity)).toEqual([]);
  });
});
