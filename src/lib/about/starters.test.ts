import { describe, expect, it } from "vitest";
import { MOST_STARTERS, starters, type Day } from "./starters";

const quiet: Day = {
  today: "2026-12-28",
  readiness: null,
  planned: null,
  budget: null,
  tasks: [],
  lastRead: null,
  has: { body: true, skills: true, money: true, library: true },
};

describe("starting questions", () => {
  it("are the usual ones on a quiet day, with one thing to have done", () => {
    expect(starters(quiet)).toEqual([
      "How has my training gone this month?",
      "Which skill should I put time into this week?",
      "What did I spend the most on this month?",
      "Add a task to stretch tonight",
    ]);
  });

  it("put what's going on today first", () => {
    const said = starters({ ...quiet, readiness: 41, budget: { name: "Food & drink", over: false }, tasks: [{ due: "2026-12-27" }] });
    expect(said.slice(0, 3)).toEqual(["Why is my readiness low today?", "How do I keep my Food & drink budget this month?", "Which of my tasks should I do first today?"]);
  });

  it("only ask about what there is", () => {
    expect(starters({ ...quiet, has: { body: false, skills: false, money: false, library: true } })).toEqual([
      "What do my notes and articles keep coming back to?",
      "Add a task to stretch tonight",
    ]);
  });

  it("leave tasks that aren't due and long titles alone", () => {
    const said = starters({ ...quiet, tasks: [{ due: "2027-01-04" }, { due: null }], lastRead: { title: "A very long title ".repeat(6), day: "2026-12-27" } });
    expect(said).toEqual(starters(quiet));
    expect(said.length).toBeLessThanOrEqual(MOST_STARTERS);
  });
});
