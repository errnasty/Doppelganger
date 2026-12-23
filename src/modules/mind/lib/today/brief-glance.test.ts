import { describe, expect, it } from "vitest";
import { BRIEF } from "@/modules/mind/sample-content";
import { briefStories } from "./brief-glance";

describe("the brief on Home", () => {
  it("takes the lead's stories, without references or markdown", () => {
    const stories = briefStories(
      [
        "### The lead",
        "",
        "**A port reopens after nine days** [3][12]. Ships are *moving* again, and [the operator](https://example.com) expects a week of delays [3].",
        "",
        "*Watch:* whether the queue shrinks by Friday.",
        "",
        "**Rates stay where they are [7]**",
        "",
        "The bank gave `no` hint of a cut.",
        "",
        "### Markets",
        "",
        "- **Not from the lead** [9].",
      ].join("\n"),
    );
    expect(stories).toEqual([
      { claim: "A port reopens after nine days", text: "Ships are moving again, and the operator expects a week of delays." },
      { claim: "Rates stay where they are", text: "The bank gave no hint of a cut." },
    ]);
  });

  it("reads a list of stories, and shows three at most", () => {
    const list = Array.from({ length: 5 }, (_, i) => `${i + 1}. **Story ${i + 1}**: it happened [${i + 1}].`).join("\n");
    expect(briefStories(list).map((s) => s.claim)).toEqual(["Story 1", "Story 2", "Story 3"]);
    expect(briefStories(list)[0].text).toBe("it happened.");
  });

  it("makes do with a brief that has no bold, or nothing at all", () => {
    expect(briefStories("Quiet today. Two pieces are worth a look [2].")).toEqual([
      { claim: "Quiet today", text: "Two pieces are worth a look." },
    ]);
    expect(briefStories("Nothing to end the sentence")).toEqual([{ claim: "Nothing to end the sentence", text: "" }]);
    expect(briefStories("")).toEqual([]);
    expect(briefStories("### The lead")).toEqual([]);
  });

  it("reads the sample's brief", () => {
    const [first, second] = briefStories(BRIEF);
    expect(first.claim).toBe("Testing yourself beats reading again");
    expect(first.text).toMatch(/^Trying to recall/);
    expect(second.claim).toBe("Most of your running should be easy");
  });
});
