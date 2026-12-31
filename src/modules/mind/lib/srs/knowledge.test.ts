import { describe, expect, it } from "vitest";
import { scoreKnowledge, type CardMemory } from "./knowledge";

const NOW = new Date("2026-12-22T00:00:00Z");
const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000);
const cards = (n: number, card: Partial<CardMemory>): CardMemory[] =>
  Array.from({ length: n }, () => ({ stability: null, intervalDays: 0, lastReviewedAt: null, dueDate: NOW, ...card }));

const read = (hours: number, newsDays = 0) => ({ minutes: hours * 60, newsDays });

describe("Knowledge", () => {
  it("waits for ten reviewed cards", () => {
    const few = [...cards(9, { stability: 60, lastReviewedAt: NOW }), ...cards(50, {})];
    expect(scoreKnowledge(few, NOW)).toMatchObject({ value: null, coverage: 0.9, trusted: false, progress: "9 of 10 cards reviewed" });
  });
  it("grows a little with hours of reading, and never by more than ten", () => {
    const learned = cards(250, { stability: 60, lastReviewedAt: NOW });
    expect([0, 1, 25, 100, 5000].map((hours) => scoreKnowledge(learned, NOW, read(hours)).value)).toEqual([50, 51, 55, 60, 60]);
    expect(scoreKnowledge(cards(2000, { stability: 60, lastReviewedAt: NOW }), NOW, read(100, 7)).value).toBe(100);
    // Someone who only reads.
    expect(scoreKnowledge([], NOW, read(9.5))).toMatchObject({ value: null, coverage: 0.95, progress: "9 of 10 hours read" });
    expect(scoreKnowledge([], NOW, read(0.5)).progress).toBe("0 of 10 cards reviewed");
    expect(scoreKnowledge([], NOW, read(16))).toMatchObject({ value: 4, trusted: true });
  });
  it("adds up to five for a week of news, and never more", () => {
    const learned = cards(250, { stability: 60, lastReviewedAt: NOW });
    expect([0, 1, 3, 7, 8].map((days) => scoreKnowledge(learned, NOW, read(0, days)).value)).toEqual([50, 51, 52, 55, 55]);
    // The news alone doesn't make a score.
    expect(scoreKnowledge([], NOW, read(1, 7)).value).toBeNull();
  });
  it("runs from nothing to 100", () => {
    const at = (n: number) => scoreKnowledge(cards(n, { stability: 60, lastReviewedAt: NOW }), NOW).value;
    expect([at(10), at(250), at(1000), at(5000)]).toEqual([10, 50, 100, 100]);
  });
  it("fades when cards aren't reviewed, and counts young memories for less", () => {
    const score = (c: Partial<CardMemory>) => scoreKnowledge(cards(200, c), NOW).value!;
    expect(score({ stability: 60, lastReviewedAt: ago(200) })).toBeLessThan(score({ stability: 60, lastReviewedAt: ago(1) }));
    expect(score({ stability: 3, lastReviewedAt: NOW })).toBeLessThan(score({ stability: 30, lastReviewedAt: NOW }));
  });
  it("uses the old interval for cards from before", () => {
    expect(scoreKnowledge(cards(10, { intervalDays: 30, dueDate: NOW }), NOW).value).toBe(9);
  });
});
