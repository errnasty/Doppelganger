import { describe, expect, it } from "vitest";
import { daysToGo, roughly } from "./pace";
import { suggest, type Facts } from "./suggest";

const quiet: Facts = { readiness: null, daysSinceGym: null, planned: null, waiting: false, cards: { due: 0, minutes: 1 }, toSort: 0, hasFeeds: true, skills: [] };
const skill = (over: Partial<Facts["skills"][number]>) => ({ id: "s", name: "Guitar", level: 6, left: 600, idleDays: 0, ...over });
const ids = (facts: Partial<Facts>) => suggest({ ...quiet, ...facts }).map((s) => s.id);
const first = (facts: Partial<Facts>) => suggest({ ...quiet, ...facts })[0];

describe("suggestions", () => {
  it("draws on all four tabs, most useful first", () => {
    expect(
      ids({ readiness: 78, daysSinceGym: 6, cards: { due: 14, minutes: 2 }, toSort: 3, skills: [skill({ left: 30 }), skill({ id: "t", idleDays: 9 })] }),
    ).toEqual(["gym", "cards", "sort", "level", "idle", "brief"]);
  });

  it("always has something to say", () => {
    expect(suggest(quiet)).toHaveLength(1);
    expect(first({}).text).toContain("Nothing is due");
  });

  it("doesn't offer a brief to someone who follows nothing", () => {
    expect(ids({ hasFeeds: false })).toEqual(["feeds"]);
    expect(first({ hasFeeds: false }).href).toBe("/feeds");
  });

  it("never sends a strained body to the gym", () => {
    expect(ids({ readiness: 41, daysSinceGym: 6 })).toEqual(["rest", "brief"]);
    expect(first({ readiness: 78, daysSinceGym: 6 }).text).toBe("You’re ready to train, and it’s been 6 days since the gym.");
    // Neither good nor bad, or not known: it only states the gap.
    expect(first({ readiness: 55, daysSinceGym: 6 }).text).toBe("It’s been 6 days since the gym.");
    expect(first({ daysSinceGym: 6 }).text).toBe("It’s been 6 days since the gym.");
  });

  it("puts today's planned workout before the gap since the gym, but not before rest", () => {
    const planned = { name: "Tempo run", size: "8.0 km" };
    expect(ids({ planned, daysSinceGym: 6 })).toEqual(["plan", "brief"]);
    expect(first({ planned }).text).toBe("Your plan has Tempo run today, 8.0 km.");
    expect(ids({ planned, readiness: 41 })).toEqual(["rest", "brief"]);
  });

  it("lets rest days be, and gives up on a gym left long ago", () => {
    expect(ids({ daysSinceGym: 2 })).toEqual(["brief"]);
    expect(ids({ daysSinceGym: 61 })).toEqual(["brief"]);
  });

  it("speaks of one as one", () => {
    expect(first({ cards: { due: 1, minutes: 1 } }).text).toBe("1 card is due. It takes about a minute.");
    expect(first({ toSort: 1 }).text).toBe("1 payment needs sorting.");
  });

  it("names the skill closest to a level, once it was started", () => {
    expect(first({ skills: [skill({ left: 90 }), skill({ name: "Chess", left: 40 })] }).text).toBe("40m more of Chess takes you to level 7.");
    expect(ids({ skills: [skill({ level: 0, left: 60, idleDays: null })] })).toEqual(["brief"]);
    expect(ids({ skills: [skill({ level: 100, left: 0 })] })).toEqual(["brief"]);
  });
});

describe("pace", () => {
  it("counts days at the pace of the last four weeks", () => {
    expect(daysToGo(560, 280, "2026-01-01", "2026-12-22")).toBe(56);
    expect(daysToGo(560, 0, "2026-01-01", "2026-12-22")).toBeNull();
  });
  it("judges a new skill on the days since it began, but at least a week", () => {
    expect(daysToGo(100, 100, "2026-12-13", "2026-12-22")).toBe(10);
    expect(daysToGo(60, 60, "2026-12-22", "2026-12-22")).toBe(7);
  });
  it("says it roughly", () => {
    expect([1, 9, 14, 30, 60, 364, 400, 800, 4000].map(roughly)).toEqual([
      "about 1 day",
      "about 9 days",
      "about 2 weeks",
      "about 4 weeks",
      "about 2 months",
      "about 12 months",
      "about a year",
      "about 2 years",
      "over 10 years",
    ]);
  });
});
