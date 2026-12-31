import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { addDays } from "@/lib/days";
import type { Planning } from "@/lib/vitals/types";
import { trainingGoals, trainingSessions } from "@/modules/body/db/schema";
import { restFor } from "./rest";
import { minutesOf } from "./rules";
import { NO_GOALS, type Exercise, type Session } from "./schema";

const [ANA, BEN] = [randomUUID(), randomUUID()];
const who = vi.hoisted(() => ({ id: "" }));
const ai = vi.hoisted(() => ({ reply: null as unknown, prompts: [] as string[], refuse: null as string | null }));
const watch = vi.hoisted(() => ({ calls: [] as { path: string; method: string; body?: { date?: string; name?: string; replaces?: string } }[], n: 0, during: null as null | (() => Promise<unknown>), refuses: null as string | null }));
const world = vi.hoisted(() => ({ planning: null as unknown }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/server", async (original) => ({ ...(await original<object>()), after: (work: () => Promise<void>) => void work() }));
vi.mock("@/lib/auth", () => ({ requireUser: async () => ({ user: { id: who.id } }), refuseInSample: async () => {} }));
vi.mock("@/lib/ai/allowance", () => ({ aiRefusal: async () => ai.refuse }));
vi.mock("@/lib/ai/provider", () => ({ aiAvailable: () => true }));
vi.mock("@/lib/ai/user-model", () => ({ userSmartModel: async () => "model" }));
vi.mock("@/lib/ai/generate-json", () => ({ generateJson: async ({ prompt }: { prompt: string }) => (ai.prompts.push(prompt), ai.reply) }));
vi.mock("@/lib/profile/timezone", () => ({ todayFor: async () => "2026-12-16" }));
vi.mock("@/lib/vitals/client", async (original) => ({
  ...(await original<object>()),
  vitalsConfigured: () => true,
  vitals: async (path: string, { method = "GET", body }: { method?: string; body?: { date?: string; name?: string; replaces?: string } }) => {
    if (path === "/planning") return world.planning;
    watch.calls.push({ path, method, body });
    if (method === "POST" && body?.date === watch.refuses) return { state: "failed", workout_id: null };
    const { during } = watch;
    watch.during = null;
    await during?.();
    return method === "POST" ? { state: "sent", workout_id: `g${++watch.n}` } : { state: "removed", workout_id: null };
  },
}));
const { askForPlan, keepPlan, putPlan, saveTrainingGoals } = await import("@/modules/body/plan-actions");
const store = await import("./store");
const { addToGarmin } = await import("./garmin");
const { plannedOn } = await import("./on-day");
const { tendPlans } = await import("./tend");

// A Wednesday, and the Sunday after it.
const TODAY = "2026-12-16";
const SUNDAY = "2026-12-20";
const on = (n: number) => addDays(TODAY, n);
const squat: Exercise = { category: "SQUAT", exercise: "BARBELL_BACK_SQUAT", label: "Back squat", part: "legs", sets: 3, reps: 5, seconds: null, weight_kg: 80, rest_s: 180 };
const legs: Session = { kind: "gym", title: "Legs", exercises: [squat], minutes: minutesOf("gym", [squat]) };
const planning = (today: string, more: Partial<Planning> = {}): Planning => ({
  today,
  name: null,
  garmin: [],
  done: [],
  readiness: null,
  load: { longest_run_km: null, longest_run_min: null, run_km: [0, 0, 0, 0], easy_share: null, sets: {}, usual_sets: {}, one_rep_max: {}, hrv: null, resting_hr: null, sleep_h: null },
  race: null,
  exercises: [{ category: "SQUAT", exercise: "BARBELL_BACK_SQUAT", label: "Back squat", part: "legs", bodyweight: false, last_reps: 5, last_weight_kg: 80 }],
  about: [],
  ...more,
});
const says = (day: string) => ({ answer: "Legs, as you haven't trained them.", days: [{ day, kind: "gym", title: "Legs", exercises: [{ name: "Back squat", sets: 3, reps: 5, weight_kg: 80 }] }] });

beforeAll(async () => {
  await db.insert(profiles).values([ANA, BEN].map((id) => ({ id, timezone: "UTC" })));
});
beforeEach(async () => {
  who.id = ANA;
  Object.assign(ai, { reply: says(on(1)), prompts: [], refuse: null });
  Object.assign(watch, { calls: [], during: null, refuses: null });
  world.planning = planning(TODAY);
  for (const id of [ANA, BEN]) await Promise.all([db.delete(trainingSessions).where(eq(trainingSessions.userId, id)), db.delete(trainingGoals).where(eq(trainingGoals.userId, id)), store.dropSuggestion(id)]);
});
afterAll(async () => {
  await db.delete(profiles).where(inArray(profiles.id, [ANA, BEN]));
});

const data = <T,>(r: { ok: true; data: T } | { ok: false; error: string }): T => {
  if (!r.ok) throw new Error(r.error);
  return r.data;
};

describe("changing the plan", () => {
  it("saves nothing until it's accepted, and can be undone", async () => {
    const found = data(await askForPlan({ text: "Legs tomorrow" }));
    expect(found.changes).toEqual([{ day: on(1), session: legs }]);
    expect(await store.sessionOn(ANA, on(1))).toBeNull();
    const { before } = data(await putPlan(found.changes));
    expect(await store.sessionOn(ANA, on(1))).toMatchObject({ title: "Legs", watch: null });
    data(await putPlan(before));
    expect(await store.sessionOn(ANA, on(1))).toBeNull();
  });

  it("carries on from a change that isn't accepted yet", async () => {
    data(await askForPlan({ text: "Make it shorter", pending: [{ day: on(2), session: legs }] }));
    expect(ai.prompts[0]).toMatch(/haven't accepted\n2026-12-18: Legs/);
    expect(ai.prompts[0]).toMatch(/"""Make it shorter"""$/);
  });

  it("says plainly when it can't", async () => {
    ai.reply = null;
    expect(await askForPlan({ text: "Legs tomorrow" })).toMatchObject({ ok: false, error: expect.stringContaining("Try again") });
    ai.refuse = "That's enough for now.";
    expect(await askForPlan({ text: "Legs tomorrow" })).toEqual({ ok: false, error: "That's enough for now." });
    expect(await putPlan([{ day: on(-1), session: legs }])).toMatchObject({ ok: false });
    expect(await putPlan([{ day: on(1), session: { ...legs, minutes: 9999 } }])).toMatchObject({ ok: false });
  });

  it("keeps each person's plan, goals and suggestions their own", async () => {
    data(await putPlan([{ day: on(1), session: legs }]));
    data(await saveTrainingGoals({ ...NO_GOALS, ipptTarget: 85 }));
    await store.suggestLater(ANA, { answer: "x", changes: [{ day: on(2), session: legs }], limits: [] });
    who.id = BEN;
    data(await putPlan([{ day: on(1), session: null }]));
    data(await keepPlan());
    expect(await addToGarmin(BEN, [on(1)])).toEqual({ added: 0, problem: null });
    expect(watch.calls).toEqual([]);
    const [ana, ben] = [await store.getPlan(ANA, TODAY), await store.getPlan(BEN, TODAY)];
    expect([ana.sessions.length, ana.goals.ipptTarget, ana.suggestion?.answer]).toEqual([1, 85, "x"]);
    expect([ben.sessions.length, ben.goals.ipptTarget, ben.suggestion]).toEqual([0, null, null]);
  });
});

describe("Garmin", () => {
  const titles = () => watch.calls.map((c) => (c.method === "POST" ? c.body!.name : c.method));

  it("gets a session once, a newer copy after a change, and loses it when it's taken out", async () => {
    data(await putPlan([{ day: on(1), session: legs }]));
    expect(await addToGarmin(ANA, [on(1)])).toEqual({ added: 1, problem: null });
    expect((await store.sessionOn(ANA, on(1)))!.watch).toBe("sent");
    const { before, old } = data(await putPlan([{ day: on(1), session: { ...legs, title: "Heavy legs" } }]));
    expect(old).toEqual([on(1)]);
    expect((await store.sessionOn(ANA, on(1)))!.watch).toBe("old");
    // Back as it was, Garmin is right again and is left alone.
    expect(data(await putPlan(before)).old).toEqual([]);
    expect(await addToGarmin(ANA, [on(1)])).toEqual({ added: 0, problem: null });
    data(await putPlan([{ day: on(1), session: { ...legs, title: "Heavy legs" } }]));
    await addToGarmin(ANA, [on(1)]);
    expect(watch.calls.at(-1)!.body!.replaces).toMatch(/^g\d+$/);
    const { sent } = await store.getGoals(ANA);
    expect(sent).toHaveLength(2);
    data(await putPlan([{ day: on(1), session: null }]));
    await vi.waitFor(() => expect(watch.calls.at(-1)).toMatchObject({ method: "DELETE", path: `/garmin/workouts/${sent[1]}` }));
  });

  it("gets a whole week, each session once, however often it's tapped", async () => {
    data(await putPlan([on(1), on(3), on(5)].map((day) => ({ day, session: legs }))));
    const both = await Promise.all([addToGarmin(ANA, [on(5), on(1), on(3)]), addToGarmin(ANA, [on(1), on(3), on(5)])]);
    expect(both.map((r) => r.added)).toEqual([3, 0]);
    expect(watch.calls.map((c) => c.body!.date)).toEqual([on(1), on(3), on(5)]);
  });

  it("says how far it got when Garmin refuses, and goes on from there", async () => {
    data(await putPlan([on(1), on(3), on(5)].map((day) => ({ day, session: legs }))));
    watch.refuses = on(3);
    expect(await addToGarmin(ANA, [on(1), on(3), on(5)])).toEqual({ added: 1, problem: "Garmin took 1, but not the rest. Wait a few minutes, then try again." });
    watch.refuses = null;
    expect(await addToGarmin(ANA, [on(1), on(3), on(5)])).toEqual({ added: 2, problem: null });
  });

  it("ends with what the plan says, also when that changes on the way", async () => {
    data(await putPlan([{ day: on(1), session: legs }]));
    watch.during = () => putPlan([{ day: on(1), session: { ...legs, title: "Heavy legs" } }]);
    expect(await addToGarmin(ANA, [on(1)])).toEqual({ added: 1, problem: null });
    expect(titles()).toEqual(["Legs", "Heavy legs"]);
    expect((await store.sessionOn(ANA, on(1)))!.watch).toBe("sent");

    data(await putPlan([{ day: on(2), session: legs }]));
    watch.during = () => putPlan([{ day: on(2), session: null }]);
    expect(await addToGarmin(ANA, [on(2)])).toEqual({ added: 0, problem: null });
    expect(titles().slice(-2)).toEqual(["Legs", "DELETE"]);
  });
});

it("a day's plan is Garmin's and its own, less what's done", async () => {
  data(await putPlan([{ day: TODAY, session: legs }]));
  const garmin = [{ date: TODAY, name: "Easy run", type: "running", duration: "40m", distance: "6.0 km", rest: false, race: false, activity_id: null, workout_id: null }];
  expect(await plannedOn(ANA, TODAY, garmin, async () => [])).toEqual({ name: "Easy run and Legs", size: null });
  expect(await plannedOn(ANA, TODAY, garmin, async () => ["strength_training"])).toEqual({ name: "Easy run", size: "6.0 km" });
  expect(await plannedOn(ANA, TODAY, [], async () => ["running"])).toEqual({ name: "Legs", size: `${legs.minutes}m` });
  expect(await plannedOn(BEN, TODAY, [], async () => [])).toBeNull();
});

describe("looking after the plan", () => {
  const at = (day: string, hour: number) => new Date(`${day}T${String(hour).padStart(2, "0")}:10:00Z`);
  /** Only Ana's: other tests' people share this database. */
  const asked: string[] = [];
  const tend = (now: Date, facts: Planning) =>
    tendPlans(now, async (userId) => {
      if (userId !== ANA) throw new Error("not in this test");
      asked.push(userId);
      return facts;
    });
  beforeEach(() => {
    asked.length = 0;
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("drafts the next week on Sunday evening, once, as a suggestion", async () => {
    await store.saveGoals(ANA, NO_GOALS);
    const next = addDays(SUNDAY, 2);
    ai.reply = { ...says(next), outline: [{ week: addDays(SUNDAY, 1), focus: "Build" }] };
    await tend(at(SUNDAY, 12), planning(SUNDAY));
    expect(ai.prompts).toHaveLength(0);
    await tend(at(SUNDAY, 17), planning(SUNDAY));
    await tend(at(SUNDAY, 18), planning(SUNDAY));
    expect(ai.prompts).toHaveLength(1);
    const plan = await store.getPlan(ANA, SUNDAY);
    expect(plan.sessions).toEqual([]);
    expect(plan.suggestion!.changes.map((c) => c.day)).toEqual([next]);
    expect(plan.outline).toEqual([{ week: addDays(SUNDAY, 1), focus: "Build" }]);
  });

  it("suggests a change after a missed session, and leaves a week that's on course alone", async () => {
    await store.saveGoals(ANA, NO_GOALS);
    data(await putPlan([{ day: TODAY, session: legs }]));
    await tend(at(on(1), 9), planning(on(1), { done: [{ date: TODAY, kind: "gym", name: "Legs", minutes: 40, distance_km: null, parts: ["legs"], workout_id: "w", activity_id: null }] }));
    expect([asked.length, ai.prompts.length]).toEqual([1, 0]);
    await db.update(trainingGoals).set({ checkedOn: null }).where(eq(trainingGoals.userId, ANA));
    ai.reply = says(on(2));
    await tend(at(on(1), 10), planning(on(1)));
    expect(ai.prompts[0]).toContain("They missed Legs yesterday.");
    expect((await store.getPlan(ANA, on(1))).suggestion!.changes[0].day).toBe(on(2));
  });

  it("doesn't wake Body's server for someone with nothing planned, or who never set it up", async () => {
    await tend(at(on(1), 9), planning(on(1)));
    await store.saveGoals(ANA, NO_GOALS);
    await tend(at(on(1), 10), planning(on(1)));
    expect(asked).toEqual([]);
  });
});

it("gave sessions planned before the rests they'd have now", async () => {
  const day = addDays(new Date().toISOString().slice(0, 10), 2);
  const named = (category: string, exercise: string, reps: number | null, weight_kg: number | null): Exercise => ({ ...squat, category, exercise, reps, seconds: reps ? null : 45, weight_kg, rest_s: 45 });
  const old = [named("SQUAT", "BARBELL_BACK_SQUAT", 5, null), named("BENCH_PRESS", "BARBELL_BENCH_PRESS", 8, 60), named("ROW", "BARBELL_ROW", 12, 40), named("CURL", "BARBELL_BICEPS_CURL", 6, 20), named("PULL_UP", "PULL_UP", 6, null), named("SQUAT", "AIR_SQUAT", 8, null), named("PLANK", "PLANK", null, null)];
  await db.insert(trainingSessions).values([
    { userId: ANA, day, kind: "gym", title: "All", exercises: old, minutes: 30 },
    { userId: BEN, day, kind: "run", title: "Easy run", exercises: [], minutes: 30 },
  ]);
  await db.execute(sql.raw(readFileSync("db/migrations/0035_rest_between_sets.sql", "utf8")));
  const [mine] = await db.select().from(trainingSessions).where(eq(trainingSessions.userId, ANA));
  const now = old.map((e) => ({ ...e, rest_s: restFor(e) }));
  expect(mine).toMatchObject({ exercises: now, minutes: minutesOf("gym", now) });
  const [run] = await db.select().from(trainingSessions).where(eq(trainingSessions.userId, BEN));
  expect(run.minutes).toBe(30);
});
