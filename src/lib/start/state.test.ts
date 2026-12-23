import { describe, expect, it } from "vitest";
import { NOT_STARTED, parseStart, tickFor } from "./state";

describe("what is remembered of getting started", () => {
  it("is off for whoever was here before there was a guide", () => {
    for (const saved of [undefined, null, "yes", 3]) expect(parseStart(saved)).toEqual(NOT_STARTED);
  });
  it("keeps what it knows, once, and drops the rest", () => {
    expect(parseStart({ on: true, done: ["search", "search", "gone", 4], hints: ["looks", "old"] })).toEqual({
      on: true,
      done: ["search"],
      hints: ["looks"],
    });
    expect(parseStart({ on: "true", done: "search", hints: null })).toEqual(NOT_STARTED);
  });
});

it("a screen ticks its step, and the screens beside it don't", () => {
  expect(tickFor("/body/activities/12")).toBe("run");
  expect(tickFor("/body/activities")).toBeNull();
  expect(tickFor("/body/activities/upload")).toBeNull();
  expect(tickFor("/money")).toBe("money");
  expect(tickFor("/money/transactions")).toBe("money");
  expect(tickFor("/money/budgets")).toBeNull();
});
