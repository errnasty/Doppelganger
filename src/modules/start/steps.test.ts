import { describe, expect, it } from "vitest";
import { HINTS, TICKED_BY_DOING } from "@/lib/start/state";
import { GUIDE_LESSONS, LESSON_IDS, LESSONS, SAMPLE_LESSONS } from "./lessons";
import { ownCards, ownExtras, sampleCards, type Begun } from "./steps";

const nothing: Begun = { ticks: [], skill: false, checkedIn: false, workout: false, kept: false, asked: false, reviewed: false, site: false, account: false, look: false, phone: null };
const done = (cards: { id: string; done: boolean }[]) => cards.filter((s) => s.done).map((s) => s.id);
const words = (text: string) => text.split(/\s+/).length;

describe("the cards on Home", () => {
  it("start with nothing done, and one that asks for nothing at all", () => {
    expect(done(ownCards(nothing))).toEqual([]);
    expect(ownCards(nothing).slice(0, 2).map((c) => c.id)).toEqual(["tabs", "skill"]);
  });
  it("tick from what is in someone's data, or from the tour", () => {
    expect(done(ownCards({ ...nothing, skill: true, checkedIn: true, asked: true, kept: true, look: true }))).toEqual(["check-in", "note", "ask", "look"]);
    expect(done(ownCards({ ...nothing, ticks: ["tabs", "skill"] }))).toEqual(["tabs", "skill"]);
  });
  it("offer the check-in once there is a skill", () => {
    expect(ownCards({ ...nothing, skill: true }).map((c) => c.id)).toContain("check-in");
    expect(ownCards(nothing).map((c) => c.id)).not.toContain("check-in");
  });
  it("leave out what this server or device doesn't have", () => {
    const has = (b: Partial<Begun>, id: string) => ownExtras({ ...nothing, ...b }).some((e) => e.id === id);
    expect(has({ workout: null }, "workout")).toBe(false);
    expect(has({}, "install")).toBe(false);
    expect(has({ phone: "iphone" }, "install")).toBe(true);
    expect(sampleCards({ ...nothing, workout: null }).some((c) => c.id === "run")).toBe(false);
  });
  it("in the sample, don't count what came with it", () => {
    expect(done(sampleCards({ ...nothing, skill: true, workout: true, kept: true, site: true, account: true }))).toEqual([]);
  });
});

describe("the tour", () => {
  it("says it in six words, and a card in three", () => {
    for (const id of LESSON_IDS) {
      expect(words(LESSONS[id].label), id).toBeLessThanOrEqual(3);
      for (const s of LESSONS[id].steps) expect(words(s.tag), s.tag).toBeLessThanOrEqual(6);
    }
    for (const hint of Object.values(HINTS)) expect(words(hint), hint).toBeLessThanOrEqual(6);
  });
  it("can be ticked, and only shows pictures of steps it has", () => {
    for (const id of LESSON_IDS) {
      expect(TICKED_BY_DOING).toContain(id);
      expect(LESSONS[id].shots.flat().every((n) => n < LESSONS[id].steps.length), id).toBe(true);
      expect(LESSONS[id].shots.length, id).toBeGreaterThan(0);
    }
  });
  it("starts each step where the one before leaves off", () => {
    for (const id of LESSON_IDS) for (const s of LESSONS[id].steps) expect(() => new RegExp(s.at)).not.toThrow();
    for (const id of [...GUIDE_LESSONS, ...SAMPLE_LESSONS]) expect(new RegExp(LESSONS[id].steps[0].at).test(LESSONS[id].start.split("?")[0]), id).toBe(true);
  });
});
