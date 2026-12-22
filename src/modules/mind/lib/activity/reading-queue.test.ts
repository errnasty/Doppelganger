import { describe, expect, it } from "vitest";
import { isPlausibleDay, ReadingReportSchema } from "./reading-entry";
import { localDay, mergeReading } from "./reading-queue";

const a = "11111111-1111-4111-8111-111111111111";
const b = "22222222-2222-4222-8222-222222222222";

describe("mergeReading", () => {
  it("sums the same item on the same day", () => {
    const q = mergeReading([{ kind: "article", id: a, day: "2026-12-22", seconds: 60 }], {
      kind: "article",
      id: a,
      day: "2026-12-22",
      seconds: 30,
    });
    expect(q).toEqual([{ kind: "article", id: a, day: "2026-12-22", seconds: 90 }]);
  });

  it("keeps days and items apart", () => {
    let q = mergeReading([], { kind: "article", id: a, day: "2026-12-22", seconds: 60 });
    q = mergeReading(q, { kind: "article", id: a, day: "2026-12-23", seconds: 60 });
    q = mergeReading(q, { kind: "article", id: b, day: "2026-12-23", seconds: 60 });
    expect(q).toHaveLength(3);
  });
});

describe("localDay", () => {
  it("uses the reader's calendar, zero-padded", () => {
    expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});

describe("isPlausibleDay", () => {
  const now = new Date("2026-12-22T12:00:00Z");
  it.each(["2026-12-22", "2026-12-23", "2026-12-01"])("accepts %s", (d) =>
    expect(isPlausibleDay(d, now)).toBe(true),
  );
  it.each(["2026-12-25", "2026-10-01", "2026-02-31", "2026-13-01"])("rejects %s", (d) =>
    expect(isPlausibleDay(d, now)).toBe(false),
  );
});

describe("ReadingReportSchema", () => {
  it("rejects negative, zero and more-than-a-day entries", () => {
    for (const seconds of [-5, 0, 90_000]) {
      const r = ReadingReportSchema.safeParse({
        entries: [{ kind: "article", id: a, day: "2026-12-22", seconds }],
      });
      expect(r.success).toBe(false);
    }
  });
});
