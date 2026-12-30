import { describe, expect, it } from "vitest";
import { newBest, volumeNote, volumeOf, type Block } from "./sets";

const lift = (best: string | null, last: string | null, record = true) => ({ best, record, last: last ? { workout_id: "1", date: "2026-12-20", best: last } : null });

describe("newBest", () => {
  it("shows the weight when that went up", () => {
    expect(newBest(lift("62.5 kg × 5", "60 kg × 8"))).toEqual({ from: "60", to: "62.5", said: "New best: 62.5 kg" });
  });
  it("shows the reps when the weight is the same, or there is none", () => {
    expect(newBest(lift("60 kg × 8", "60 kg × 6"))).toEqual({ from: "6", to: "8", said: "New best: 8 reps at 60 kg" });
    expect(newBest(lift("12 reps", "10 reps"))).toEqual({ from: "10", to: "12", said: "New best: 12 reps" });
    expect(newBest(lift("90 sec", "75 sec"))).toEqual({ from: "75", to: "90", said: "New best: 90 sec" });
  });
  it.each([
    ["it isn't the best so far", lift("62.5 kg × 5", "60 kg × 5", false)],
    ["there was nothing before it", lift("62.5 kg × 5", null)],
    ["a lighter weight won on reps", lift("55 kg × 12", "60 kg × 5")],
    ["they can't be compared", lift("60 kg × 5", "12 reps")],
    ["nothing was recorded", lift(null, "60 kg × 5")],
  ])("shows nothing when %s", (_, e) => expect(newBest(e)).toBeNull());
});

describe("total volume", () => {
  const block = (exercise: string, sets: [number | null, number | null][]) => ({ exercise, sets: sets.map(([weight, reps]) => ({ weight, reps })) }) as Block;
  it("is weight times reps, twice for a pair of dumbbells", () => {
    const known = [{ exercise: "PRESS", pair: false }, { exercise: "DUMBBELL_CURL", pair: true }];
    expect(volumeOf([block("PRESS", [[60, 5], [62.5, 5], [null, 12]]), block("DUMBBELL_CURL", [[10, 10]])], known)).toBe(813);
    expect(volumeOf([], known)).toBe(0);
  });
  it("says what it couldn't count", () => {
    const set = (weight_kg: number | null, reps: number | null) => ({ weight_kg, reps }) as Parameters<typeof volumeNote>[0][number];
    expect(volumeNote([set(60, 5)])).toBeNull();
    expect(volumeNote([set(60, 5), set(null, 8)])).toBe("1 set without a weight isn't counted");
    expect(volumeNote([set(60, 5), set(null, 8), set(null, 8)])).toBe("2 sets without a weight aren't counted");
    expect(volumeNote([set(null, 8)])).toBe("No weights entered");
    // A plank has no reps, so there's nothing it could have added.
    expect(volumeNote([set(60, 5), set(null, null)])).toBeNull();
  });
});
