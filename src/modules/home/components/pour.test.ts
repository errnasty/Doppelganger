import { expect, it } from "vitest";
import { flowsOf } from "./pour";

it("groups a day's hours by the stat they go with, the most first", () => {
  expect(
    flowsOf([
      { feeds: "stamina", minutes: 30 },
      { feeds: null, minutes: 60 },
      { feeds: "stamina", minutes: 60 },
      { feeds: "knowledge", minutes: 0 },
    ]),
  ).toEqual([
    { colour: "stamina", share: 0.6 },
    { colour: "accent", share: 0.4 },
  ]);
  expect(flowsOf([{ feeds: "strength", minutes: 0 }])).toEqual([]);
});
