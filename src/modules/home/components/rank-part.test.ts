import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { World } from "@/lib/vitals/types";
import { compare } from "@/modules/home/lib/world/compare";
import { RankPart } from "./rank-part";

const body: World = {
  today: "2026-12-01",
  vo2max: null,
  resting_hr: null,
  active_minutes: null,
  five_km: null,
  longest_run_m: null,
  lifts: [{ key: "bench", weight_kg: 80, ratio: 1, date: "2026-08-03" }],
  other_lifts: [],
  needs_weight: false,
  pull_ups: null,
  gym_days: 2,
  lifts_as_of: null,
  weekly_volume: null,
  training_load: null,
};
const shown = (world: World) => {
  const strength = compare({ age: 30, sex: "male" }, world, null).parts[1];
  return { share: strength.share, html: renderToStaticMarkup(createElement(RankPart, { part: strength, body: world })) };
};

describe("Strength after a long break", () => {
  it("ranks the same, and says from when it is", () => {
    const [fresh, old] = [shown(body), shown({ ...body, lifts_as_of: "2026-08-03" })];
    expect(old.share).toBe(fresh.share);
    expect(old.html).toContain("Last lift 3 Aug 2026");
    expect(fresh.html).not.toContain("Last lift");
  });
});
