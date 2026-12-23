import { describe, expect, it } from "vitest";
import { ownSteps, sampleSteps, type Begun } from "./steps";

const nothing: Begun = { ticks: [], skill: false, workout: false, kept: false, reviewed: false, site: false, account: false, look: false, phone: null };
const ids = (steps: { id: string; done: boolean }[]) => steps.filter((s) => s.done).map((s) => s.id);

describe("the getting-started steps", () => {
  it("start with nothing done, and one that asks for no account anywhere else", () => {
    const steps = ownSteps(nothing);
    expect(ids(steps)).toEqual([]);
    expect(steps[0].id).toBe("skill");
  });
  it("tick from what is in someone's data", () => {
    expect(ids(ownSteps({ ...nothing, skill: true, kept: true, account: true, look: true, ticks: ["search"] }))).toEqual([
      "skill",
      "note",
      "account",
      "search",
      "look",
    ]);
  });
  it("leave out what this server or device doesn't have", () => {
    const has = (b: Partial<Begun>, id: string) => ownSteps({ ...nothing, ...b }).some((s) => s.id === id);
    expect(has({ workout: null }, "workout")).toBe(false);
    expect(has({}, "install")).toBe(false);
    expect(has({ phone: "iphone" }, "install")).toBe(true);
    expect(sampleSteps({ ...nothing, workout: null }).some((s) => s.id === "run")).toBe(false);
  });
  it("in the sample, don't count what came with it", () => {
    expect(ids(sampleSteps({ ...nothing, skill: true, workout: true, kept: true, site: true, account: true }))).toEqual([]);
  });
});
