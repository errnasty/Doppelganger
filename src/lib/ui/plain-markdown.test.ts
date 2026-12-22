import { describe, expect, it } from "vitest";
import { markdownPreview, plainMarkdown } from "./plain-markdown";

describe("plainMarkdown", () => {
  it("keeps the words and the lines, and drops the marks", () => {
    expect(plainMarkdown("### The lead\n\nThe sun and moon **line up** [[1]](#cite-1).")).toBe(
      "The lead\n\nThe sun and moon line up [1].",
    );
    expect(plainMarkdown("- [ ] Call *Ada*\n- [notes](/n/1) on `tides`")).toBe("Call Ada\n• notes on tides");
    expect(plainMarkdown("See [[Spring tides|tides]] and [[Moon]].")).toBe("See tides and Moon.");
  });

  it("leaves ordinary characters alone", () => {
    expect(plainMarkdown("5 * 3 = 15, snake_case_name, C# and #tag, a_b")).toBe("5 * 3 = 15, snake_case_name, C# and #tag, a_b");
  });
});

describe("markdownPreview", () => {
  it("copes with text already squeezed onto one line or cut off", () => {
    expect(markdownPreview("## Spring tides The **sun and moon** line up.")).toBe("Spring tides The sun and moon line up.");
    expect(markdownPreview("Tides are **strongest when")).toBe("Tides are strongest when");
  });
});
