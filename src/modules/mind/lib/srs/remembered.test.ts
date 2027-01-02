import { describe, expect, it } from "vitest";
import { type CardMemory, countRemembered } from "./remembered";

const NOW = new Date("2026-12-22T00:00:00Z");
const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000);
const cards = (n: number, card: Partial<CardMemory>): CardMemory[] =>
  Array.from({ length: n }, () => ({ stability: null, intervalDays: 0, lastReviewedAt: null, dueDate: NOW, ...card }));

describe("cards remembered", () => {
  it("counts lasting ones in full, and knows nothing before a review", () => {
    expect(countRemembered(cards(250, { stability: 60, lastReviewedAt: NOW }), NOW)).toBe(250);
    expect(countRemembered(cards(50, {}), NOW)).toBeNull();
  });
  it("fades when cards aren't reviewed, and counts young memories for less", () => {
    const known = (c: Partial<CardMemory>) => countRemembered(cards(200, c), NOW)!;
    expect(known({ stability: 60, lastReviewedAt: ago(200) })).toBeLessThan(known({ stability: 60, lastReviewedAt: ago(1) }));
    expect(known({ stability: 3, lastReviewedAt: NOW })).toBe(20);
  });
  it("uses the old interval for cards from before", () => {
    expect(countRemembered(cards(10, { intervalDays: 30, dueDate: NOW }), NOW)).toBe(9);
  });
});
