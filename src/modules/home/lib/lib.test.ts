import { describe, expect, it } from "vitest";
import { clock, duration, totalHours } from "../format";
import { isKind } from "./activities";
import { dayTotal, detect } from "./detect";
import { levelAt, minutesFor, progress, rankOf, startsRank } from "./levels";
import { dueReminder, isPushEndpoint } from "./reminder";

describe("levels", () => {
  it("takes 10,000 hours to reach the last one", () => {
    expect([0, 59, 60, 239, 240, 600_000, 9_999_999].map(levelAt)).toEqual([0, 0, 1, 1, 2, 100, 100]);
    for (let l = 1; l <= 100; l++) expect([levelAt(minutesFor(l) - 1), levelAt(minutesFor(l))]).toEqual([l - 1, l]);
  });
  it("says how far the next one is", () => {
    expect(progress(150)).toEqual({ level: 1, fraction: 0.5, left: 90 });
    expect(progress(700_000)).toEqual({ level: 100, fraction: 1, left: 0 });
  });
  it("names the ranks", () => {
    expect([0, 9, 10, 34, 35, 99, 100].map(rankOf)).toEqual(["Novice", "Novice", "Apprentice", "Journeyman", "Adept", "Virtuoso", "Master"]);
    expect([0, 9, 10, 11, 100].map(startsRank)).toEqual([false, false, true, false, true]);
  });
});

describe("detected hours", () => {
  const run = (date: string, seconds: number, type = "trail_running") => ({ date, seconds, type });
  const read = (day: string, seconds: number, ...tagIds: string[]) => ({ day, seconds, tagIds });
  it("adds up the linked sources by day, and nothing else", () => {
    const found = detect(
      { activities: ["running"], tagIds: ["a", "b"] },
      [run("2026-12-21", 1800), run("2026-12-21", 600, "treadmill_running"), run("2026-12-21", 9000, "yoga")],
      [read("2026-12-21", 300, "a", "b"), read("2026-12-22", 60, "b"), read("2026-12-22", 900, "c"), read("2026-12-22", 900)],
    );
    expect([...found]).toEqual([["2026-12-21", 45], ["2026-12-22", 1]]);
  });
  it("stops at 8 hours a day", () => {
    expect(detect({ activities: ["hiking"], tagIds: [] }, [run("2026-12-21", 40_000, "hiking")], []).get("2026-12-21")).toBe(480);
  });
  it("knows Garmin's names for a sport", () => {
    const yes = [["running", "virtual_run"], ["cycling", "road_biking"], ["cycling", "indoor_cycling"], ["swimming", "lap_swimming"], ["strength", "strength_training"]];
    for (const [id, type] of yes) expect(isKind(id, type), type).toBe(true);
    for (const [id, type] of [["running", "rowing"], ["tennis", "table_tennis"], ["walking", "running"], ["nope", "running"]]) {
      expect(isKind(id, type), type).toBe(false);
    }
  });
});

describe("the reminder", () => {
  const person = { timezone: "Asia/Singapore", reminderMinutes: 21 * 60, lastRemindedOn: null };
  const at = (utc: string) => new Date(`2026-12-22T${utc}:00Z`);
  it("goes out from the chosen time until three hours later, once a day", () => {
    expect(dueReminder(person, at("12:59"))).toBeNull();
    expect(dueReminder(person, at("13:00"))).toBe("2026-12-22");
    expect(dueReminder(person, at("15:59"))).toBe("2026-12-22");
    expect(dueReminder({ ...person, lastRemindedOn: "2026-12-22" }, at("13:15"))).toBeNull();
    expect(dueReminder({ ...person, reminderMinutes: 18 * 60 }, at("13:15"))).toBeNull();
    // Past midnight in Singapore: a new day, whose reminder isn't due yet.
    expect(dueReminder(person, at("16:05"))).toBeNull();
  });
  it("is only ever sent to a browser's own push service", () => {
    for (const ok of ["https://fcm.googleapis.com/fcm/send/x", "https://web.push.apple.com/x", "https://updates.push.services.mozilla.com/wpush/v2/x"]) {
      expect(isPushEndpoint(ok), ok).toBe(true);
    }
    for (const bad of ["http://fcm.googleapis.com/x", "https://fcm.googleapis.com.evil.com/x", "https://localhost/x", "https://fcm.googleapis.com:8080/x", "https://a@evil.com/.push.apple.com", "nope"]) {
      expect(isPushEndpoint(bad), bad).toBe(false);
    }
  });
});

it("reads times the way people say them", () => {
  expect([0, 45, 60, 90].map(duration)).toEqual(["0m", "45m", "1h", "1h 30m"]);
  expect([45, 60, 90, 120_000].map(totalHours)).toEqual(["45m", "1 hour", "1 hour", "2,000 hours"]);
  expect(clock(21 * 60).toLowerCase()).toBe("9:00 pm");
});

describe("a day's practice over several skills", () => {
  const skill = (id: string, activities: string[], tagIds: string[] = []) => ({ id, sources: { activities, tagIds } });
  const day = (m: Record<string, number>) => new Map(Object.entries(m));
  it("counts an hour two skills share once", () => {
    const total = dayTotal([skill("run", ["running"]), skill("race", ["running"]), skill("guitar", [])]);
    expect(total(day({ run: 60, race: 60, guitar: 30 }))).toBe(90);
  });
  it("adds skills with nothing in common, by hand or not", () => {
    const total = dayTotal([skill("run", ["running"]), skill("read", [], ["a"]), skill("guitar", []), skill("chess", [])]);
    expect(total(day({ run: 60, read: 20, guitar: 30, chess: 10, stopped: 500 }))).toBe(120);
  });
});
