import { describe, expect, it } from "vitest";
import type { World } from "@/lib/vitals/types";
import { compare, type Person, vo2maxOf } from "./compare";
import { ahead, below, zAt } from "./normal";
import { LIFTED, VO2MAX } from "./norms";
import { arrivalOf, nextAfter, placeOf, RANKS, rankOf, TOP_PLACE, topPeople, topShare } from "./ranks";

const MAN: Person = { age: 25, sex: "male" };
const NOTHING: World = { today: "2026-12-01", vo2max: null, resting_hr: null, active_minutes: null, five_km: null, longest_run_m: null, lifts: [], other_lifts: [], needs_weight: false, pull_ups: null, gym_days: null, lifts_as_of: null };
const lift = (key: "squat" | "bench" | "deadlift", ratio: number) => ({ key, ratio, weight_kg: ratio * 80, date: "2026-11-20" });
const shareOf = (person: Person, body: Partial<World>, id: string) =>
  compare(person, { ...NOTHING, ...body }, null).parts.flatMap((p) => p.measures).find((m) => m.id === id)!.share!;

describe("the normal curve", () => {
  it("matches the printed tables", () => {
    expect(below(0)).toBeCloseTo(0.5, 6);
    expect(below(1.96)).toBeCloseTo(0.975, 4);
    expect(below(-1)).toBeCloseTo(0.1587, 4);
    expect(zAt(0.9)).toBeCloseTo(1.2816, 3);
  });
});

describe("ranks", () => {
  it("start where they say", () => {
    for (const [tier, r] of RANKS.entries()) expect(rankOf(r.top)).toMatchObject({ tier, step: 1, name: `${r.name} III` });
    expect(rankOf(0.51).name).toBe("Bronze I");
    expect(rankOf(0.15).name).toBe("Gold II");
    expect(rankOf(0.0004).name).toBe("Sun I");
  });

  it("lead from one to the next", () => {
    let rank = rankOf(1);
    const seen = [rank.name];
    for (let next = nextAfter(rank); next; next = nextAfter(rank)) {
      expect(rankOf(next.share).name).toBe(next.rank.name);
      rank = next.rank;
      seen.push(rank.name);
    }
    expect(seen).toHaveLength(21);
    expect(seen.at(-1)).toBe("Sun I");
  });

  it("are celebrated once, a step more quietly than a rank", () => {
    const [goldII, goldI, moon] = [rankOf(0.15), rankOf(0.11), rankOf(0.03)];
    expect(placeOf(goldII)).toBe(7);
    expect(placeOf(rankOf(0.0004))).toBe(TOP_PLACE);
    expect(arrivalOf(goldII, null)).toEqual({ kind: "rank", rank: goldII, was: null });
    expect(arrivalOf(goldII, 7)).toBeNull();
    expect(arrivalOf(goldII, 12)).toBeNull();
    expect(arrivalOf(goldI, 7)).toEqual({ kind: "step", rank: goldI, was: 2 });
    expect(arrivalOf(moon, 7)).toEqual({ kind: "rank", rank: moon, was: 2 });
  });

  it("are said in round numbers", () => {
    expect([topShare(1), topShare(0.163), topShare(0.0034), topShare(0.0005)]).toEqual(["Top 100%", "Top 16%", "Top 0.3%", "Top 0.05%"]);
    expect([topPeople(1), topPeople(0.163), topPeople(0.0005)]).toEqual(["Top 5.8 billion in the world", "Top 950 million in the world", "Top 3 million in the world"]);
  });
});

describe("the tables", () => {
  it("only ever rise", () => {
    const rows = [...Object.values(VO2MAX).flat(), ...Object.values(LIFTED).flatMap((l) => Object.values(l).flat())];
    for (const row of rows) expect(row).toEqual([...row].sort((a, b) => a - b));
  });
});

describe("comparing someone", () => {
  it("reads the middle and the edge of the VO2 max table", () => {
    expect(shareOf(MAN, { vo2max: 48 }, "vo2max")).toBeCloseTo(0.5, 2);
    expect(shareOf(MAN, { vo2max: 61.8 }, "vo2max")).toBeCloseTo(0.1, 2);
    expect(shareOf({ age: 45, sex: "female" }, { vo2max: 26.7 }, "vo2max")).toBeCloseTo(0.5, 2);
    // Older than the table goes, and further than it goes.
    expect(shareOf({ age: 90, sex: "male" }, { vo2max: 24.4 }, "vo2max")).toBeCloseTo(0.5, 2);
    expect(shareOf(MAN, { vo2max: 95 }, "vo2max")).toBeCloseTo(0.0005, 4);
  });

  it("knows the published VO2 max of a 19:57 five kilometres", () => {
    expect(vo2maxOf(5000, 19 * 60 + 57)).toBeCloseTo(50, 0);
  });

  it("counts a slower heart, more minutes and a heavier lift as better", () => {
    expect(shareOf(MAN, { resting_hr: 65 }, "resting_hr")).toBeCloseTo(0.5, 2);
    expect(shareOf(MAN, { resting_hr: 50 }, "resting_hr")).toBeCloseTo(0.025, 3);
    expect(shareOf(MAN, { active_minutes: 135 }, "active_minutes")).toBeCloseTo(0.5, 2);
    expect(shareOf(MAN, { active_minutes: 250 }, "active_minutes")).toBeCloseTo(0.25, 2);
    expect(shareOf(MAN, { active_minutes: 0 }, "active_minutes")).toBeGreaterThan(0.99);
    // The middle of those who compete, among the fifth of men who train.
    expect(shareOf(MAN, { lifts: [lift("bench", 1.53)] }, "bench")).toBeCloseTo(0.099, 2);
    expect(shareOf(MAN, { lifts: [lift("bench", 1.15)] }, "bench")).toBeCloseTo(0.178, 2);
  });

  it("never drops for doing better", () => {
    const checks: [keyof World, number, number, number][] = [["vo2max", 15, 80, 1], ["resting_hr", 95, 36, -1], ["active_minutes", 0, 900, 10], ["gym_days", 0, 7, 0.25]];
    for (const [key, from, to, step] of checks) {
      let last = 1;
      for (let v = from; step > 0 ? v <= to : v >= to; v += step) {
        const share = shareOf(MAN, { [key]: v }, key);
        expect(share).toBeLessThanOrEqual(last + 1e-9);
        last = share;
      }
    }
    for (const key of ["squat", "bench", "deadlift"] as const) {
      let last = 1;
      for (let r = 0.1; r < 4.5; r += 0.05) {
        const share = shareOf(MAN, { lifts: [lift(key, r)] }, key);
        expect(share).toBeLessThanOrEqual(last + 1e-9);
        last = share;
      }
    }
  });

  it("compares a press and a pull through the bench, for less than a lift people compete in", () => {
    const other = (key: "press" | "pull", ratio: number) => ({ key, ratio, label: "Row", weight_kg: ratio * 80, date: "2026-11-20" });
    const strength = (body: Partial<World>) => compare(MAN, { ...NOTHING, ...body }, null).parts[1];
    const bench = strength({ lifts: [lift("bench", 1.26)] });
    expect(strength({ other_lifts: [other("press", 1.26 * 0.63)] }).share).toBeCloseTo(bench.share!, 6);
    expect(strength({ other_lifts: [other("pull", 1.26)] }).measures[0]).toMatchObject({ id: "pull", estimated: true });
    const weak = { lifts: [lift("bench", 0.2)] };
    const [alone, withPull, withSquat] = [strength(weak), strength({ ...weak, other_lifts: [other("pull", 1.3)] }), strength({ lifts: [...weak.lifts, lift("squat", 1.9)] })];
    expect(withPull.share!).toBeLessThan(alone.share!);
    expect(withSquat.share!).toBeLessThan(withPull.share!);
  });

  it("says nothing it can't know", () => {
    const { parts, rank } = compare(MAN, { ...NOTHING, resting_hr: 55, gym_days: 3, longest_run_m: 12_000 }, { days: 0, minutes: null, cards: null });
    expect(parts.map((p) => p.rank)).toEqual([null, null, null]);
    expect(parts[0].measures.find((m) => m.id === "longest_run")).toEqual({ id: "longest_run", value: 12_000, share: null });
    expect(rank).toBeNull();
    // One part isn't a whole person; two are.
    const runner = { ...NOTHING, vo2max: 55.2 };
    expect(compare(MAN, runner, null)).toMatchObject({ rank: null, parts: [{ rank: { name: "Gold III" } }, {}, {}] });
    expect(compare(MAN, runner, { days: 7, minutes: 60, cards: 0.9 }).rank).not.toBeNull();
  });

  it("doesn't lift someone for giving up reading", () => {
    const strong = { ...NOTHING, vo2max: 60, lifts: [lift("squat", 2.5)] };
    const reading = compare(MAN, strong, { days: 2, minutes: 15, cards: null });
    const stopped = compare(MAN, strong, { days: 0, minutes: 0, cards: null });
    expect(stopped.parts[2].share!).toBeGreaterThan(reading.parts[2].share!);
    expect(stopped.share!).toBeGreaterThan(reading.share!);
  });

  it("puts the parts together, and says what would lift each", () => {
    const body = { ...NOTHING, vo2max: 52, five_km: { seconds: 1500, source: "run" as const, date: "2026-11-01" }, resting_hr: 55, active_minutes: 260, lifts: [lift("squat", 1.4), lift("bench", 1.05), lift("deadlift", 1.8)], gym_days: 3 };
    const all = compare(MAN, body, { days: 5, minutes: 35, cards: null });
    const shares = all.parts.map((p) => p.share!);
    expect(all.share!).toBeGreaterThan(Math.min(...shares));
    expect(all.share!).toBeLessThan(Math.max(...shares));
    const stamina = all.parts[0];
    expect(stamina.next!.id).toBe("vo2max");
    const after = compare(MAN, { ...body, vo2max: stamina.next!.value }, null).parts[0];
    expect(after.rank).toEqual(stamina.next!.rank);
    // Half a step less isn't enough.
    expect(compare(MAN, { ...body, vo2max: stamina.next!.value - 0.5 }, null).parts[0].rank).toEqual(stamina.rank);
  });

  it("holds the furthest at one in two thousand", () => {
    expect(ahead(99)).toBeCloseTo(0.0005, 4);
  });
});
