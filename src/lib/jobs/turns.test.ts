import { describe, expect, it } from "vitest";
import { JOBS, LANES, turnOf } from "./turns";

const turn = (job: { everyMinutes: number } | { at: string }, now: string) =>
  turnOf(job, new Date(now)).toISOString().slice(0, 16);

it("every job has one lane", () => {
  expect(LANES.flat().map((j) => j.path).sort()).toEqual(JOBS.map((j) => j.path).sort());
});

describe("a job's turn", () => {
  it("starts on the clock for one that repeats", () => {
    expect(turn({ everyMinutes: 5 }, "2026-12-22T13:59:59Z")).toBe("2026-12-22T13:55");
    expect(turn({ everyMinutes: 5 }, "2026-12-22T14:00:00Z")).toBe("2026-12-22T14:00");
    expect(turn({ everyMinutes: 360 }, "2026-12-22T13:00:00Z")).toBe("2026-12-22T12:00");
  });
  it("is today's once its time has come, and yesterday's before that", () => {
    expect(turn({ at: "14:50" }, "2026-12-22T14:50:00Z")).toBe("2026-12-22T14:50");
    expect(turn({ at: "14:50" }, "2026-12-22T14:49:59Z")).toBe("2026-12-21T14:50");
    expect(turn({ at: "06:40" }, "2026-12-22T23:59:00Z")).toBe("2026-12-22T06:40");
  });
});
