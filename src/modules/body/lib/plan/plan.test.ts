import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/days";
import type { Exercise as Known, Planning } from "@/lib/vitals/types";
import { briefing, eventsOf, ipptLines, loadLines } from "./brief";
import { equipmentLine, equipmentOf, isWeightOpen } from "./equipment";
import { points, repsFor, runFor } from "./ippt";
import { PUSH_UPS, RUN, SIT_UPS } from "./ippt-tables";
import { isHard, jump, METHOD, strain, withinLimits } from "./limits";
import { restFor, restForSets, restSaid, restTook, usualRest } from "./rest";
import { changesFrom, fit, layOut, minutesOf, openOn, print, safeWeight, weekdayOf, type Around, type Own, type Reply } from "./rules";
import { NO_GOALS, type Exercise, type Session } from "./schema";
import { amount, lasting } from "./words";

// A Wednesday.
const TODAY = "2026-12-16";
const on = (n: number) => addDays(TODAY, n);

const known: Known[] = [
  { category: "BENCH_PRESS", exercise: "BARBELL_BENCH_PRESS", label: "Bench press", part: "chest", bodyweight: false, last_reps: 5, last_weight_kg: 60 },
  { category: "SQUAT", exercise: "BARBELL_BACK_SQUAT", label: "Back squat", part: "legs", bodyweight: false, last_reps: 5, last_weight_kg: 80 },
  { category: "PUSH_UP", exercise: "PUSH_UP", label: "Push-up", part: "chest", bodyweight: true, last_reps: null, last_weight_kg: null },
];
const NO_LOAD: Planning["load"] = { longest_run_km: null, longest_run_min: null, run_km: [0, 0, 0, 0], easy_share: null, sets: {}, usual_sets: {}, one_rep_max: {}, hrv: null, resting_hr: null, sleep_h: null };
const run = (day: string, name: string, more: Partial<Planning["garmin"][number]> = {}): Planning["garmin"][number] => ({ date: day, name, type: "running", duration: "40m", distance: "6.0 km", rest: false, race: false, activity_id: null, workout_id: null, ...more });
const around = (more: Partial<Around> = {}): Around => ({ today: TODAY, known, garmin: [], now: new Map(), longest: 60, load: NO_LOAD, readiness: null, equipment: "", days: null, events: [], ...more });
const lift = (sets: number, more: Partial<Exercise> = {}): Exercise => ({ category: "SQUAT", exercise: "BARBELL_BACK_SQUAT", label: "Back squat", part: "legs", sets, reps: 5, seconds: null, weight_kg: 80, rest_s: 120, ...more });
const gym = (exercises: Exercise[], more: Partial<Session> = {}): Session => ({ kind: "gym", title: "Legs", minutes: minutesOf("gym", exercises), exercises, ...more });
const asked = (minutes: number): Session => ({ kind: "run", title: "Easy run", minutes, exercises: [] });

const reply = (days: Reply["days"], more: Partial<Reply> = {}): Reply => ({ answer: "Done.", days, ...more });

describe("equipment at home", () => {
  it("is a choice, which also reads what was typed before there was one", () => {
    expect(["", "  ", "Full gym", "Gym Equipment", "home gym", "Pull-up bar", "Gym mat"].map(equipmentOf)).toEqual(["none", "none", "gym", "gym", "gym", "some", "some"]);
    expect(["", "Gym Equipment", "Pull-up bar"].map(equipmentLine)).toEqual([expect.stringContaining("nothing but the floor"), expect.stringContaining("a full gym"), "At home they have: Pull-up bar."]);
  });
});

describe("what their goals say", () => {
  const push = { name: "Push-up", sets: 3, reps: 12 };
  const known = [
    { category: "PUSH_UP", exercise: "PUSH_UP", label: "Push-up", bodyweight: false, part: "chest" as const, last_reps: null, last_weight_kg: null },
    { category: "ROW", exercise: "BARBELL_ROW", label: "Barbell row", bodyweight: false, part: "back" as const, last_reps: 8, last_weight_kg: 50 },
  ];
  const both = (day: string) => reply([{ day, kind: "home", title: "Home", exercises: [push, { name: "Barbell row", sets: 3, reps: 8, weight_kg: 50 }] }]);

  it("keeps a home session to what they have", () => {
    const bare = changesFrom(both(on(1)), around({ known }));
    expect(bare.changes[0].session!.exercises.map((e) => e.label)).toEqual(["Push-up"]);
    expect(bare.limits).toEqual(["Left out Barbell row: your goals say you have no equipment at home."]);
    expect(changesFrom(both(on(1)), around({ known, equipment: "Full gym" })).changes[0].session!.exercises).toHaveLength(2);
  });

  it("plans nothing on a day they rest, unless they asked for it, and can always clear one", () => {
    const days = [weekdayOf(TODAY)];
    const held = changesFrom(both(on(1)), around({ known, days }));
    expect(held.changes).toEqual([]);
    expect(held.limits[0]).toMatch(/isn’t one of your training days\.$/);
    expect(changesFrom(both(on(1)), around({ known })).changes).toHaveLength(1);
    const there = changesFrom(both(on(1)), around({ known })).changes[0].session!;
    expect(changesFrom(reply([{ day: on(1), kind: "rest" }]), around({ days, now: new Map([[on(1), there]]) })).changes).toEqual([{ day: on(1), session: null }]);
  });

  it("doesn't count down to a test that is over", () => {
    const goals = { ...NO_GOALS, ipptTarget: 85, ipptDate: on(-3) };
    expect(ipptLines(goals, TODAY)[0]).toContain("is over");
    expect(ipptLines({ ...goals, ipptDate: on(3) }, TODAY)[0]).toContain(`, on ${on(3)}.`);
  });

  it("knows which exercises still need a weight", () => {
    const e = (exercise: string, weight_kg: number | null, reps: number | null = 8) => isWeightOpen({ exercise, weight_kg, reps });
    expect([e("BARBELL_ROW", null), e("BARBELL_ROW", 50), e("PUSH_UP", null), e("PULL_UP", null), e("PLANK", null, null)]).toEqual([true, false, false, false, false]);
  });
});

describe("rest between sets", () => {
  const rest = (category: string, exercise: string, reps: number | null, weight_kg: number | null) => restFor({ category, exercise, reps, weight_kg });

  it("is longest after a few heavy reps, also when the weight isn't known yet", () => {
    expect([rest("SQUAT", "BARBELL_BACK_SQUAT", 5, 80), rest("SQUAT", "BARBELL_BACK_SQUAT", 5, null), rest("BENCH_PRESS", "", 8, 60), rest("ROW", "BARBELL_ROW", 12, 40)]).toEqual([180, 180, 120, 90]);
    expect([rest("CURL", "BARBELL_BICEPS_CURL", 8, 20), rest("PULL_UP", "PULL_UP", 6, null), rest("SQUAT", "AIR_SQUAT", 8, null), rest("PLANK", "PLANK", null, null)]).toEqual([90, 120, 60, 60]);
  });

  it("goes by the heaviest set, and needs two of them", () => {
    const set = (reps: number, weight_kg: number) => ({ category: "SQUAT", exercise: "BARBELL_BACK_SQUAT", reps, weight_kg });
    expect([restForSets([set(12, 40), set(5, 80)]), restForSets([set(5, 80)]), restForSets([{ ...set(5, 80), category: null, exercise: null }, set(5, 80)])]).toEqual([180, null, null]);
  });

  it("is said shortly, beside the middle one of what the watch timed", () => {
    expect([restSaid(60), restSaid(90), restSaid(180), restTook(105), restTook(60)]).toEqual(["1 min", "90 s", "3 min", "1:45", "1:00"]);
    expect([usualRest([{ rest_s: 300 }, { rest_s: 100 }, { rest_s: 120 }, { rest_s: null }]), usualRest([{}])]).toEqual([120, null]);
  });

  it("can be another one when they ask, within reason", () => {
    const rests = (rest_s?: number) => changesFrom(reply([{ day: on(1), kind: "gym", title: "Legs", exercises: [{ name: "back squat", sets: 3, reps: 5, weight_kg: 80, rest_s }] }]), around()).changes[0].session!.exercises[0].rest_s;
    expect([rests(), rests(65), rests(5), rests(9000)]).toEqual([180, 60, 30, 300]);
  });
});

describe("IPPT points", () => {
  it("never go down with more reps or a faster run, and stop at 25, 25 and 50", () => {
    for (const table of [PUSH_UPS, SIT_UPS]) for (const row of table) expect(row.every((p, i) => i === 0 || p >= row[i - 1])).toBe(true);
    for (const row of RUN) expect(row.every((p, i) => i === 0 || p <= row[i - 1])).toBe(true);
    expect(points({ age: 20, pushUps: 99, sitUps: 99, runS: 400 })).toEqual({ pushUps: 25, sitUps: 25, run: 50, total: 100 });
    expect(points({ age: 20, pushUps: 0, sitUps: 0, runS: 3600 }).total).toBe(0);
  });

  it("give the least that is enough", () => {
    const me = { age: 25, pushUps: 40, sitUps: 38, runS: 690 };
    const now = points(me).total;
    const target = now + 2;
    const push = repsFor(target, "pushUps", me)!;
    expect(points({ ...me, pushUps: push }).total).toBeGreaterThanOrEqual(target);
    expect(points({ ...me, pushUps: push - 1 }).total).toBeLessThan(target);
    const time = runFor(target, me)!;
    expect(points({ ...me, runS: time }).total).toBeGreaterThanOrEqual(target);
    expect(points({ ...me, runS: time + 1 }).total).toBeLessThan(target);
    expect(runFor(100, { ...me, pushUps: 1 })).toBeNull();
  });

  it("tell the AI only what was given", () => {
    expect(ipptLines(NO_GOALS)).toEqual([]);
    expect(ipptLines({ ...NO_GOALS, ipptTarget: 85, pushUps: 40 }).at(-1)).toBe("Their last results: 40 push-ups.");
    expect(ipptLines({ ...NO_GOALS, ipptTarget: 85, ipptAge: 25, pushUps: 60, sitUps: 60, runS: 500 }).at(-1)).toMatch(/enough already/);
  });
});

describe("weights", () => {
  const squat = { last_reps: 5, last_weight_kg: 80 };
  it("go up one step at most for as many reps, and never fall below last time by themselves", () => {
    expect(safeWeight(120, 5, squat, 93)).toBe(82.5);
    expect(safeWeight(61, 5, { last_reps: 5, last_weight_kg: 61 })).toBe(61);
    expect(safeWeight(80, 5, squat, 93)).toBe(80);
    expect(safeWeight(70, 5, squat, 93)).toBe(70);
    expect(safeWeight(12, 10, { last_reps: 10, last_weight_kg: 8 })).toBe(9);
  });
  it("follow the best lift when the reps differ", () => {
    // 93 kg once is 66 kg for 10 with two left, and there are no plates for 66.
    expect(safeWeight(80, 10, squat, 93)).toBe(65);
    expect(safeWeight(80, 10, squat)).toBe(80);
    expect(safeWeight(100, 3, { last_reps: 10, last_weight_kg: 60 }, 93)).toBe(77.5);
  });
  it("stay open for a lift with nothing written down", () => {
    expect(safeWeight(50, 5, { last_reps: null, last_weight_kg: null })).toBeNull();
  });
});

describe("limits", () => {
  const load = { ...NO_LOAD, longest_run_min: 50, longest_run_km: 8 };
  it("keep a run within a tenth of the longest in 30 days", () => {
    expect(withinLimits(on(1), asked(55), around({ load }))).toEqual({ session: asked(55), limit: null });
    const held = withinLimits(on(1), asked(90), around({ load }));
    expect(held.session!.minutes).toBe(55);
    expect(held.limit).toBe("Run kept to 55 min, 10% over your longest run in the last 30 days, 50 min.");
    expect(withinLimits(on(1), asked(40), around()).session!.minutes).toBe(20);
  });

  it("go easier today after a bad night, and only today", () => {
    const tired = around({ load, readiness: { date: TODAY, value: 41 } });
    expect(withinLimits(TODAY, gym([lift(4)]), tired).session!.exercises[0]).toMatchObject({ sets: 2, weight_kg: 70 });
    expect(withinLimits(TODAY, asked(50), tired).session!.minutes).toBe(27);
    expect(withinLimits(on(1), gym([lift(4)]), tired).limit).toBeNull();
    // Yesterday's readiness says nothing of today.
    expect(strain({ ...tired, readiness: { date: on(-1), value: 20 } })).toBeNull();
    expect(strain({ ...tired, readiness: null, load: { ...load, hrv: { now: 41.4, low: 48, high: 60, state: "low" } } })).toBe("your HRV this week is 41 ms, under your usual 48 to 60");
  });

  it("spare the legs before a hard run", () => {
    const garmin = [run(on(2), "Intervals")];
    const held = withinLimits(on(1), gym([lift(5), lift(4, { exercise: "LUNGE" }), lift(3, { part: "chest", exercise: "BARBELL_BENCH_PRESS" })]), around({ garmin }));
    expect(held.session!.exercises.map((e) => e.sets)).toEqual([5, 1, 3]);
    expect(held.limit).toContain("Garmin has Intervals the next day");
    expect(withinLimits(on(1), gym([lift(8)]), around({ garmin: [run(on(2), "Recovery run")] })).limit).toBeNull();
  });

  it("ease off before an event, then rest", () => {
    const events = [{ day: on(7), name: "IPPT" }];
    expect(withinLimits(on(1), gym([lift(4)]), around({ events })).session!.exercises[0]).toMatchObject({ sets: 2, weight_kg: 80 });
    expect(withinLimits(on(5), gym([lift(2)]), around({ events })).session).toBeNull();
    expect(withinLimits(on(8), gym([lift(4)]), around({ events })).limit).toBeNull();
    // A race that is only in Garmin's calendar counts too, and the goal race once.
    const garmin = [run(on(3), "Club 10K", { race: true }), run(on(4), "Easy run"), run(on(9), "City half", { race: true })];
    const race = { date: on(9), label: "Half marathon" } as Planning["race"];
    expect(eventsOf({ race, garmin }, { ipptTarget: null, ipptDate: null })).toEqual([{ day: on(9), name: "half marathon" }, { day: on(3), name: "Club 10K" }]);
  });

  it("warn of a big step in Garmin's own plan, and leave it there", () => {
    expect(jump(run(on(1), "Long run", { distance: "12.0 km" }), load)).toMatch(/^50% longer .* 8.8 km is safer\.$/);
    expect(jump(run(on(1), "Easy run", { distance: "8.5 km" }), load)).toBeNull();
    expect(jump(run(on(1), "10K", { distance: "10.0 km", race: true }), load)).toBeNull();
  });

  it("know a hard run by its name, or as the longest of the week", () => {
    const week = [run(on(0), "Easy run"), run(on(2), "Run", { distance: "14.0 km" }), run(on(3), "Easy run", { distance: "5.0 km" })];
    expect(week.map((r) => isHard(r, week))).toEqual([false, true, false]);
    expect(isHard(run(on(1), "Tempo run"), [])).toBe(true);
  });

  it("each name where they come from", () => {
    for (const m of METHOD) expect(m.href).toMatch(/^https:\/\//);
  });
});

describe("what the AI answers", () => {
  const squats = { name: "back squat", sets: 3, reps: 5, weight_kg: 80 };

  it("becomes sessions of exercises that exist, within the time", () => {
    const { changes } = changesFrom(
      reply([{ day: on(1), kind: "gym", title: "Push and legs", exercises: [squats, { name: "Bench press", sets: 5, reps: 5, weight_kg: 60 }, { name: "Moon jump", sets: 3, reps: 5 }, { name: "Push-ups", sets: 5, seconds: 45 }] }], { limit_minutes: 30 }),
      around({ load: { ...NO_LOAD, longest_run_min: 40 } }),
    );
    expect(changes).toHaveLength(1);
    const { session } = changes[0];
    expect(session!.exercises.map((e) => e.label)).not.toContain("Moon jump");
    expect(session!.exercises[0].label).toBe("Back squat");
    expect(session!.minutes).toBeLessThanOrEqual(30);
  });

  it("never touches a day that's over, one too far off, or a day with Garmin's run", () => {
    const garmin = [run(on(1), "Easy run")];
    const { changes } = changesFrom(
      reply([on(-1), on(30), "tomorrow"].map((day) => ({ day, kind: "gym" as const, exercises: [squats] })).concat([{ day: on(1), kind: "run", title: "More", minutes: 20 } as never])),
      around({ garmin }),
    );
    expect(changes).toEqual([]);
  });

  it("leaves out a day that would stay the same", () => {
    const first = changesFrom(reply([{ day: on(1), kind: "gym", title: "Legs", exercises: [squats] }]), around()).changes;
    // As the database hands it back: the same, in another order.
    const back = { exercises: first[0].session!.exercises.map((e) => Object.fromEntries(Object.entries(e).reverse()) as Exercise), minutes: first[0].session!.minutes, title: "Legs", kind: "gym" as const };
    expect(changesFrom(reply([{ day: on(1), kind: "gym", title: "Legs", exercises: [squats] }]), around({ now: new Map([[on(1), back]]) })).changes).toEqual([]);
    expect(changesFrom(reply([{ day: on(1), kind: "rest" }]), around({ now: new Map([[on(1), back]]) })).changes).toEqual([{ day: on(1), session: null }]);
  });

  it("says what was held back", () => {
    const { changes, limits } = changesFrom(reply([{ day: on(1), kind: "run", title: "Long run", minutes: 60 }]), around({ load: { ...NO_LOAD, longest_run_min: 30 } }));
    expect(changes[0].session!.minutes).toBe(33);
    expect(limits).toHaveLength(1);
  });

  it("loses the last sets first when time is short", () => {
    const all = [lift(4), lift(4, { exercise: "A" }), lift(4, { exercise: "B" })];
    const short = fit("gym", all, 30);
    expect(short[0].exercise).toBe(all[0].exercise);
    expect(short[0].sets).toBeGreaterThanOrEqual(short.at(-1)!.sets);
    expect(minutesOf("gym", short)).toBeLessThanOrEqual(30);
  });
});

describe("the two weeks", () => {
  const own = (day: string, more: Partial<Own> = {}): Own => ({ ...gym([lift(3)]), day, watch: null, ...more });
  const did = (day: string, kind: string, id = "a1") => ({ date: day, kind, name: "x", minutes: 40, distance_km: null, parts: [], workout_id: null, activity_id: id });

  it("put Garmin's first, and tick off what was done", () => {
    const days = layOut({
      today: TODAY,
      garmin: [run(on(-1), "Easy run", { activity_id: "a1" }), run(on(1), "Tempo run"), run(on(1), "Legs", { type: "strength_training", workout_id: "ours" })],
      done: [did(on(-1), "run"), did(on(-2), "gym", "a2")],
      sessions: [own(on(-2)), own(on(-1), { kind: "run", exercises: [] }), own(on(1))],
      sent: ["ours"],
    });
    expect(days).toHaveLength(14);
    const at = (day: string) => days.find((d) => d.day === day)!.items.map((i) => [i.own, i.status]);
    expect(at(on(-2))).toEqual([[true, "done"]]);
    // One run can't be both Garmin's and the plan's own.
    expect(at(on(-1))).toEqual([[false, "done"], [true, "missed"]]);
    // The copy on the watch isn't shown twice.
    expect(at(on(1))).toEqual([[false, null], [true, null]]);
    expect(openOn(days, TODAY)).toBe(on(1));
  });
});

describe("the briefing", () => {
  const planning: Planning = {
    today: TODAY,
    name: "10K plan",
    garmin: [run(on(1), "Long run", { distance: "12.0 km" })],
    done: [],
    readiness: { date: TODAY, value: 45 },
    load: { ...NO_LOAD, longest_run_km: 8, longest_run_min: 50, easy_share: 62, sets: { legs: 9 }, usual_sets: { legs: 6 }, hrv: { now: 44, low: 48, high: 60, state: "low" } },
    race: null,
    exercises: known,
    about: [],
  };
  it("carries the figures the limits come from", () => {
    const lines = loadLines(planning).join("\n");
    expect(lines).toContain("legs 9 (usually 6)");
    expect(lines).toContain("below their normal range of 48 to 60");
    expect(lines).toContain("62% of the time");
    expect(lines).toContain("Garmin's Long run on 2026-12-17 is 50% longer");
  });
  it("says which days are open, and what waits for an answer", () => {
    const text = briefing({ planning, goals: { ...NO_GOALS, days: [0, 3] }, sessions: [], outline: [], sent: [], reason: "asked", pending: [{ day: on(1), session: gym([lift(3)]) }] });
    expect(text).toMatch(/2026-12-17 Thu, open: Garmin: Long run/);
    expect(text).toMatch(/2026-12-18 Fri, they don't train/);
    expect(text).toMatch(/haven't accepted\n2026-12-17: Legs/);
  });
});

it("writes sizes as people say them", () => {
  expect([45, 60, 75].map(lasting)).toEqual(["45m", "1h", "1h 15m"]);
  expect([lift(3), lift(2, { reps: null, seconds: 60, weight_kg: null }), lift(4, { reps: null, seconds: 45, weight_kg: null })].map(amount)).toEqual(["3 × 5 · 80 kg", "2 × 1 min", "4 × 45 s"]);
  expect(print(null)).toBe("");
});
