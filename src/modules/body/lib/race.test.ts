import { describe, expect, it } from "vitest";
import type { Race } from "@/lib/vitals/types";
import { gap, paceSaid } from "./race";

const race = (more: Partial<Race>): Race => ({
  distance: "10k",
  label: "10 km",
  target_s: 2700,
  date: "2027-03-01",
  days_left: 60,
  predicted: { seconds: 2800, date: "2026-12-29" },
  earlier: { seconds: 2900, date: "2026-11-17" },
  pace: "on_pace",
  week: { start: "2026-12-28", done_m: 0, target_m: null, source: null },
  ...more,
});

describe("the race ahead, in words", () => {
  it("says how far off the goal is and whether they'll make it", () => {
    expect(paceSaid(race({}))).toBe("Garmin predicts 46:40 today, 1m 40s slower than your goal. You’ve gained 1m 40s in 6 weeks. Keep that up and you’ll make it.");
    expect(paceSaid(race({ pace: "behind" }))).toContain("which isn’t quite enough by race day.");
    expect(paceSaid(race({ pace: "behind", earlier: { seconds: 2750, date: "2026-11-17" } }))).toContain("It hasn’t improved in 6 weeks.");
    expect(paceSaid(race({ pace: "there", predicted: { seconds: 2600, date: "2026-12-29" } }))).toContain("within reach already");
  });
  it("claims nothing without the figures for it", () => {
    expect(paceSaid(race({ pace: null, earlier: null }))).toBe("Garmin predicts 46:40 today, 1m 40s slower than your goal.");
    expect(paceSaid(race({ predicted: null, pace: null }))).toContain("hasn’t predicted");
    expect(paceSaid(race({ days_left: -3, pace: null }))).toContain("has been");
  });
  it("writes a gap plainly", () => {
    expect([gap(45), gap(60), gap(100)]).toEqual(["45s", "1m", "1m 40s"]);
  });
});
