import { describe, expect, it } from "vitest";
import { ActiveClock, IDLE_AFTER_MS } from "./active-clock";

const min = 60_000;

describe("ActiveClock", () => {
  it("counts continuous reading in full", () => {
    const c = new ActiveClock(0);
    for (let t = 0; t <= 10 * min; t += min) c.activity(t);
    expect(c.take(10 * min)).toBe(600);
  });

  it("stops two minutes after the last activity", () => {
    const c = new ActiveClock(0);
    expect(c.take(60 * min)).toBe(IDLE_AFTER_MS / 1000);
  });

  it("does not credit the idle gap when activity resumes", () => {
    const c = new ActiveClock(0);
    c.activity(30 * min); // 2 min counted, 28 idle
    expect(c.take(31 * min)).toBe(180);
  });

  it("does not count hidden time, and resumes on return", () => {
    const c = new ActiveClock(0);
    c.setVisible(min, false);
    c.activity(5 * min); // ignored while hidden
    c.setVisible(10 * min, true);
    expect(c.take(11 * min)).toBe(120);
  });

  it("starts at zero when the page opens in the background", () => {
    const c = new ActiveClock(0, false);
    expect(c.take(min)).toBe(0);
    c.setVisible(min, true);
    expect(c.take(2 * min)).toBe(60);
  });

  it("hands each second out once and carries the remainder", () => {
    const c = new ActiveClock(0);
    expect(c.take(1500)).toBe(1);
    expect(c.take(2000)).toBe(1);
    expect(c.take(2000)).toBe(0);
  });

  it("survives the clock moving backwards", () => {
    const c = new ActiveClock(10 * min);
    c.activity(9 * min);
    expect(c.take(9 * min)).toBe(0);
    expect(c.take(11 * min)).toBeLessThanOrEqual(120);
  });
});
