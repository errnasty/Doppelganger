import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ASLEEP_PATIENCE_MS, DOZES_MS, forgetVitals, FRESH_MS, KEEP_MS, PATIENCE_MS, recall, WakingError, whenAnswered } from "./memory";

const later = <T>(value: T, ms: number) => vi.fn(() => new Promise<T>((resolve) => setTimeout(resolve, ms, value)));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  for (const id of ["a", "b"]) forgetVitals(id);
  vi.useRealTimers();
});

describe("what Vitals said before", () => {
  it("asks once for the same thing at the same time, and not again for a minute", async () => {
    const ask = later(1, 50);
    const both = Promise.all([recall("a", "/stats", ask), recall("a", "/stats", ask)]);
    await vi.advanceTimersByTimeAsync(50);
    expect(await both).toEqual([{ data: 1, old: false }, { data: 1, old: false }]);
    await recall("a", "/stats", ask);
    expect(ask).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(FRESH_MS);
    const again = recall("a", "/stats", ask);
    await vi.advanceTimersByTimeAsync(50);
    await again;
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("never gives one person's answer to another", async () => {
    await recall("a", "/stats", async () => "a's");
    expect(await recall("b", "/stats", async () => "b's")).toEqual({ data: "b's", old: false });
  });

  it("shows the last answer while the server wakes, and has the new one ready after", async () => {
    await recall("a", "/stats", async () => "before");
    await vi.advanceTimersByTimeAsync(FRESH_MS);
    const asked = recall("a", "/stats", later("after", 8_000), { patient: false });
    await vi.advanceTimersByTimeAsync(PATIENCE_MS);
    expect(await asked).toEqual({ data: "before", old: true });
    const answered = whenAnswered("a");
    await vi.advanceTimersByTimeAsync(8_000);
    await answered;
    expect(await recall("a", "/stats", later("unused", 0))).toEqual({ data: "after", old: false });
  });

  it("hardly waits when the server has been quiet long enough to be asleep", async () => {
    await recall("a", "/stats", async () => "before");
    await vi.advanceTimersByTimeAsync(DOZES_MS + 1);
    const asked = recall("a", "/stats", later("after", 8_000), { patient: false });
    await vi.advanceTimersByTimeAsync(ASLEEP_PATIENCE_MS);
    expect(await asked).toEqual({ data: "before", old: true });
    await vi.advanceTimersByTimeAsync(8_000);
  });

  it("says so when there is nothing to show, or only something from yesterday", async () => {
    const first = expect(recall("a", "/stats", later(1, 8_000), { patient: false })).rejects.toBeInstanceOf(WakingError);
    await vi.advanceTimersByTimeAsync(PATIENCE_MS);
    await first;
    await vi.advanceTimersByTimeAsync(KEEP_MS + 8_000);
    const next = expect(recall("a", "/stats", later(2, 8_000), { patient: false })).rejects.toBeInstanceOf(WakingError);
    await vi.advanceTimersByTimeAsync(PATIENCE_MS);
    await next;
  });

  it("forgets everything of someone who changed something, also what was on its way", async () => {
    const before = recall("a", "/gym", later("old", 100));
    forgetVitals("a");
    await vi.advanceTimersByTimeAsync(100);
    await before;
    expect((await recall("a", "/gym", async () => "new")).data).toBe("new");
  });

  it("doesn't make a screen wait twice for a server that didn't come up", async () => {
    await expect(recall("a", "/x", async () => Promise.reject(new Error("down")))).rejects.toThrow("down");
    const ask = later("up", 0);
    await expect(recall("a", "/x", ask, { patient: false })).rejects.toThrow("down");
    expect(ask).not.toHaveBeenCalled();
  });

  it("keeps no failures for anyone willing to wait", async () => {
    await expect(recall("a", "/x", async () => Promise.reject(new Error("down")))).rejects.toThrow("down");
    expect((await recall("a", "/x", async () => "up")).data).toBe("up");
  });
});
