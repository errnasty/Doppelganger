import { describe, expect, it } from "vitest";
import { activityMessage, morningMessage, nextWeek, weekMessage, type Done } from "./messages";

const none = { due: 0, minutes: 0 };
const run = (id: string, km: number, minutes: number, type = "running"): Done => ({
  id, type, date: "2026-12-20", name: "Morning run", seconds: minutes * 60, distance: `${km} km`, duration: `${minutes}m`,
});

describe("the morning", () => {
  it("says how ready someone is, what's planned and what's due", () => {
    expect(morningMessage({ readiness: 82, planned: { name: "Easy run", size: "6.0 km" }, cards: { due: 12, minutes: 3 } })).toMatchObject({
      title: "Ready to train: 82",
      body: "Easy run, 6.0 km is on your plan. 12 cards due, about 3 minutes.",
    });
    expect(morningMessage({ readiness: 41, planned: null, cards: none })?.title).toBe("An easy day today: 41");
    expect(morningMessage({ readiness: null, planned: null, cards: { due: 1, minutes: 0 } })).toMatchObject({ title: "Good morning", body: "1 card due, about 1 minute." });
  });
  it("stays quiet with nothing to say", () => {
    expect(morningMessage({ readiness: null, planned: null, cards: none })).toBeNull();
  });
});

describe("after an activity", () => {
  const before = [run("a", 5, 30), run("b", 6, 36, "trail_running"), run("c", 7, 40)];
  it("says when it was the longest, and what's left to the next level", () => {
    const said = activityMessage(run("d", 8.2, 45), [run("d", 8.2, 45), ...before], [{ name: "Running", level: 6, left: 40, levelBefore: 6 }]);
    expect(said).toEqual({
      title: "Morning run: 8.2 km in 45m",
      body: "Your longest in the last 30 days. 40m more to Running level 7.",
      url: "/body/activities/d",
    });
  });
  it("claims no record after a longer one, or with little to go by", () => {
    expect(activityMessage(run("d", 6.5, 60), before, []).body).not.toContain("longest");
    expect(activityMessage(run("d", 9, 60), before.slice(0, 2), []).body).not.toContain("longest");
    expect(activityMessage(run("d", 9, 60, "cycling"), before, []).body).not.toContain("longest");
  });
  it("leads with a new level", () => {
    expect(activityMessage(run("d", 5, 30), [], [{ name: "Running", level: 7, left: 900, levelBefore: 6 }])).toMatchObject({
      title: "Running is now level 7",
      body: "Morning run: 5 km in 30m.",
    });
  });
});

describe("the week", () => {
  const quiet = { minutes: 0, before: 0, stats: [], activities: null, levels: [], next: null };
  it("says what changed, what may be behind it, and one thing to try", () => {
    const stats = [{ label: "Strength", now: 50, before: 49 }, { label: "Stamina", now: 64, before: 61 }];
    expect(weekMessage({ ...quiet, minutes: 360, before: 240, stats, activities: [4, 2], next: "Try an hour of Guitar." })).toMatchObject({
      title: "Your week: 6h of practice",
      body: "2h more than last week. Stamina up 3: 4 activities, against 2 the week before. Try an hour of Guitar.",
    });
  });
  it("doesn't put Knowledge down to training, and stays quiet after an empty week", () => {
    expect(weekMessage({ ...quiet, stats: [{ label: "Knowledge", now: 30, before: 35 }], activities: [4, 2] })?.body).toBe("Knowledge down 5.");
    expect(weekMessage({ ...quiet, next: "Try an hour of Guitar." })).toBeNull();
  });
  it("suggests what was left alone, then what's within reach", () => {
    const guitar = { name: "Guitar", minutes: 0, left: 300, level: 2, idleDays: 12 };
    const running = { name: "Running", minutes: 90, left: 120, level: 6, idleDays: 1 };
    expect(nextWeek([running, guitar])).toBe("Try an hour of Guitar. You last practised it 12 days ago.");
    expect(nextWeek([running, { ...guitar, idleDays: 0 }])).toBe("2h more of Running takes you to level 7.");
    expect(nextWeek([{ ...running, left: 900 }])).toBeNull();
  });
});
