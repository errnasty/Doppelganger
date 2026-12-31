import { describe, expect, it } from "vitest";
import { type About, lastSeen, openedWords, statusOf, weeksActive, tabTotals } from "./status";

const [TODAY, WEEK] = ["2026-12-31", "2026-12-28"];
const FINE: About = { joined: true, invitedOn: null, setUp: { on: true, done: 6, total: 6 }, connections: { working: 2, stopped: 0 }, errors: { week: 0, month: 1 }, weeks: [WEEK] };
const status = (change: Partial<About>) => statusOf({ ...FINE, ...change }, TODAY, WEEK).text;

describe("someone's status", () => {
  it("says what's worth helping with first", () => {
    expect(status({})).toBe("Working well");
    expect(status({ connections: { working: 1, stopped: 1 }, errors: { week: 9, month: 9 } })).toBe("A connection stopped");
    expect(status({ setUp: { on: true, done: 2, total: 6 } })).toBe("Setting up");
    expect(status({ setUp: { on: true, done: 2, total: 6 }, weeks: ["2026-12-14"] })).toBe("Stopped during setup");
    // Put away, so not being waited for.
    expect(status({ setUp: { on: false, done: 2, total: 6 } })).toBe("Working well");
    expect(status({ errors: { week: 5, month: 5 } })).toBe("Getting errors");
    expect(status({ weeks: ["2026-12-07"] })).toBe("Away for a while");
  });
  it("doesn't judge what it can't know", () => {
    expect(status({ weeks: [], connections: null, setUp: null })).toBe("No problems");
    expect(status({ joined: false })).toBe("Invited");
    expect(status({ joined: false, invitedOn: "2026-12-30" })).toBe("Invited 1 day ago");
    expect(status({ joined: false, invitedOn: TODAY })).toBe("Invited today");
  });
});

it("says when the app was opened by the week, never closer", () => {
  const opened = (weeks: string[], joined = true) => openedWords({ ...FINE, weeks, joined }, WEEK);
  expect([opened(["2026-12-14", WEEK]), opened(["2026-12-21"]), opened(["2026-12-07"]), opened([]), opened([], false)]).toEqual([
    "Opened this week",
    "Opened last week",
    "Opened 3 weeks ago",
    "No visit counted yet",
    "Hasn't signed in yet",
  ]);
  expect(weeksActive([WEEK, "2026-12-14"], "2026-12-14", WEEK)).toBe("2 of 3");
  expect(weeksActive([WEEK], "2026-01-05", WEEK)).toBe("1 of 8");
  expect([lastSeen(TODAY, TODAY), lastSeen("2026-12-28", TODAY), lastSeen("2026-12-12", TODAY)]).toEqual(["today", "this week", "2 weeks ago"]);
});

it("adds up tabs only for enough people besides the owner", () => {
  const week = "2026-12-28";
  const visit = (userId: string, ...tabs: string[]) => ({ userId, week, tabs });
  const asked = { ownerId: "owner", thisWeek: week, tabs: ["home", "money"] as const };
  const two = [visit("owner", "home", "money"), visit("a", "home"), visit("b", "home", "money")];
  expect(tabTotals(two, asked)).toBeNull();
  // Someone who isn't counted, and another week, make no difference.
  expect(tabTotals([...two, visit("c"), { ...visit("d", "home"), week: "2026-12-21" }], asked)).toBeNull();
  expect(tabTotals([...two, visit("c", "home")], asked)).toEqual({ of: 3, used: [{ id: "home", n: 3 }, { id: "money", n: 1 }] });
});
