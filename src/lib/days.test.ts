import { describe, expect, it } from "vitest";
import { hourIn } from "./days";

describe("the hour where someone is", () => {
  it("goes by their own zone, with midnight as 0", () => {
    expect(hourIn("Asia/Singapore", new Date("2026-12-29T10:30:00Z"))).toBe(18);
    expect(hourIn("Asia/Singapore", new Date("2026-12-29T16:05:00Z"))).toBe(0);
    expect(hourIn("America/New_York", new Date("2026-12-29T16:05:00Z"))).toBe(11);
  });
});
