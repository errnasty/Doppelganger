import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/days";
import { fillReading, fillSpending, findTogether, type Days } from "./together";

const FIRST = "2026-07-01";
const span = (n: number) => Array.from({ length: n }, (_, i) => addDays(FIRST, i));
/** Noise that is the same on every run, from 0 up to 1. */
const noise = (i: number, salt: number) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const NOTHING: Days = { asleep: new Map(), trained: new Map(), spent: new Map(), read: new Map() };
const HOUR = 3600;

describe("what goes together", () => {
  it("finds a difference that is there, and says how big it is", () => {
    const days = span(150);
    const trains = (i: number) => noise(i, 1) < 0.5;
    const found = findTogether({
      ...NOTHING,
      trained: new Map(days.map((d, i) => [d, trains(i) ? 45 * 60 : 0])),
      asleep: new Map(days.map((d, i) => [addDays(d, 1), 7 * HOUR + (trains(i) ? 30 * 60 : 0) + (noise(i, 2) - 0.5) * HOUR])),
      spent: new Map(days.map((d, i) => [d, (trains(i) ? 30 : 50) + noise(i, 3) * 20])),
    });
    const said = Object.fromEntries(found.findings.map((f) => [f.id, f.text]));
    const longer = Number(said["training-sleep"].match(/about (\d+) minutes longer/)?.[1]);
    expect(longer).toBeGreaterThan(22);
    expect(longer).toBeLessThan(38);
    expect(said["training-spending"]).toMatch(/^On days you train, you spend about 3\d% less\.$/);
    expect(found.findings[0].basis).toMatch(/^\d+ days with training, \d+ without$/);
  });

  it("stays quiet about chance", () => {
    let said = 0;
    for (let salt = 10; salt < 40; salt += 1) {
      const days = span(150);
      said += findTogether({
        asleep: new Map(days.map((d, i) => [d, 7 * HOUR + noise(i, salt) * 2 * HOUR])),
        trained: new Map(days.map((d, i) => [d, noise(i, salt + 100) < 0.4 ? HOUR : 0])),
        spent: new Map(days.map((d, i) => [d, noise(i, salt + 200) * 80])),
        read: new Map(days.map((d, i) => [d, noise(i, salt + 300) < 0.5 ? HOUR : 0])),
      }).findings.length;
    }
    // 30 people about whom nothing is true.
    expect(said).toBeLessThanOrEqual(4);
  });

  it("isn't fooled by weekends or by a dear month", () => {
    const days = span(180);
    const weekend = (d: string) => [0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay());
    const { findings, asked } = findTogether({
      ...NOTHING,
      // Trains mostly at weekends and in the later months, when more is spent anyway.
      trained: new Map(days.map((d, i) => [d, noise(i, 5) < (weekend(d) ? 0.75 : 0.3) + (i > 90 ? 0.15 : 0) ? HOUR : 0])),
      spent: new Map(days.map((d, i) => [d, 20 + (weekend(d) ? 60 : 0) + (i > 90 ? 40 : 0) + noise(i, 6) * 15])),
    });
    expect(asked).toBe(1);
    expect(findings).toEqual([]);
  });

  it("doesn't take a rest day after training for a rest day after sleeping long", () => {
    const days = span(180);
    // Every other day, more or less, with a longer night after each.
    const trains: boolean[] = [];
    days.forEach((_, i) => trains.push(noise(i, 7) < (trains[i - 1] ? 0.15 : 0.85)));
    const { findings, asked } = findTogether({
      ...NOTHING,
      trained: new Map(days.map((d, i) => [d, trains[i] ? HOUR : 0])),
      asleep: new Map(days.map((d, i) => [addDays(d, 1), 7 * HOUR + (trains[i] ? 30 * 60 : 0) + (noise(i, 8) - 0.5) * HOUR])),
    });
    expect(asked).toBe(2);
    expect(findings.map((f) => f.id)).toEqual(["training-sleep"]);
  });

  it("asks nothing before there are enough days", () => {
    const days = span(30);
    const few = findTogether({
      ...NOTHING,
      trained: new Map(days.map((d, i) => [d, i % 2 ? HOUR : 0])),
      asleep: new Map(days.map((d, i) => [d, (i % 2 ? 8 : 6) * HOUR])),
    });
    expect(few).toEqual({ findings: [], asked: 0 });
    expect(findTogether(NOTHING)).toEqual({ findings: [], asked: 0 });
  });

  it("answers the same every time", () => {
    const days = span(120);
    const data = { ...NOTHING, trained: new Map(days.map((d, i) => [d, noise(i, 1) < 0.5 ? HOUR : 0])), spent: new Map(days.map((d, i) => [d, noise(i, 2) * 50])) };
    expect(findTogether(data)).toEqual(findTogether(data));
  });
});

describe("days without a record", () => {
  it("takes a short gap between payments for nothing spent, and a long one for missing", () => {
    const filled = fillSpending(new Map([["2026-07-01", 5], ["2026-07-04", 8], ["2026-07-20", 3]]));
    expect(filled.get("2026-07-02")).toBe(0);
    expect(filled.has("2026-07-10")).toBe(false);
    expect(filled.size).toBe(5);
  });
  it("counts reading from the first day there was any", () => {
    expect([...fillReading(new Map([["2026-07-03", 600]]), "2026-07-05")]).toEqual([["2026-07-03", 600], ["2026-07-04", 0], ["2026-07-05", 0]]);
    expect(fillReading(new Map(), "2026-07-05").size).toBe(0);
  });
});
