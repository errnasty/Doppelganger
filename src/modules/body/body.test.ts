import { describe, expect, it } from "vitest";
import { formatRaceTime, localToday, parseRaceTime } from "./format";
import { addSet, blockFor, describeSet, fromBlocks, isComplete, summarise, toBlocks } from "./sets";

const set = (exercise: string, reps: number | null, weight: number | null) => ({
  category: "SQUAT",
  exercise,
  label: exercise,
  part: "legs" as const,
  reps,
  weight_kg: weight,
  duration_s: null,
});

describe("gym sets", () => {
  const sets = [set("A", 5, 60), set("A", 5, 65), set("B", 8, null), set("A", 3, 70)];

  it("groups neighbours and keeps the order of the session", () => {
    const blocks = toBlocks(sets);
    expect(blocks.map((b) => [b.exercise, b.sets.length])).toEqual([["A", 2], ["B", 1], ["A", 1]]);
    expect(fromBlocks(blocks)).toEqual(sets.map(({ label: _, part: __, ...rest }) => rest));
  });

  it("copies the last set, starting from last time's weight", () => {
    const block = addSet(
      blockFor({ category: "SQUAT", exercise: "A", label: "A", bodyweight: false, last_reps: 5, last_weight_kg: 60 }),
    );
    expect(block.sets.map((s) => s.weight)).toEqual([60, 60]);
    expect(new Set(block.sets.map((s) => s.key)).size).toBe(2);
  });

  it("wants reps for a lift and a time for a hold", () => {
    expect(isComplete([])).toBe(false);
    expect(isComplete(toBlocks([set("A", null, 60)]))).toBe(false);
    expect(isComplete(toBlocks(sets))).toBe(true);
    const plank = { ...set("PLANK", null, null), category: "PLANK", duration_s: 60 };
    expect(isComplete(toBlocks([plank]))).toBe(true);
  });

  it("says what one set was", () => {
    const plank = { ...set("A", null, null), duration_s: 45 };
    expect([set("A", 5, 62.5), set("A", 12, null), plank, { ...plank, weight_kg: 10 }, set("A", null, null)].map(describeSet)).toEqual([
      "62.5 kg × 5",
      "12 reps",
      "45 sec",
      "10 kg, 45 sec",
      "Not recorded",
    ]);
  });

  it("summarises an exercise in one line", () => {
    expect(summarise([set("A", 5, 60), set("A", 5, 65)])).toBe("2 × 5 · 60–65 kg");
    expect(summarise([set("A", 8, null)])).toBe("1 × 8");
    expect(summarise([set("A", null, null)])).toBe("1 set");
  });
});

describe("race times", () => {
  it("reads what people type", () => {
    expect(parseRaceTime("45:00")).toBe(2700);
    expect(parseRaceTime("45")).toBe(2700);
    // A 2.4 km can be that quick, a race can't.
    expect([parseRaceTime("9:40"), parseRaceTime("9:40", 300)]).toEqual([null, 580]);
    expect(parseRaceTime("1:45:00")).toBe(6300);
    for (const bad of ["", "fast", "45:75", "5", "1:2:3:4", "99:00:00"]) {
      expect(parseRaceTime(bad), bad).toBeNull();
    }
  });
  it("writes them back the same way", () => {
    for (const t of ["45:00", "1:45:05"]) expect(formatRaceTime(parseRaceTime(t)!)).toBe(t);
  });
});

it("local today is a plain date", () => {
  expect(localToday(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
});
