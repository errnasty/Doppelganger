import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { masterySkills as skills, skillCheckins } from "@/modules/home/db/schema";
import { appendMessage, loadThread, settleOffer } from "@/modules/mind/actions/ask-threads";
import { askMemory, askThreads, directoryItems, directoryTasks } from "@/modules/mind/db/schema";
import type { AnswerChart } from "@/modules/mind/lib/ai/ask/charts";
import type { Offer } from "@/modules/mind/lib/ai/ask/offers";
import { createSink } from "@/modules/mind/lib/ai/ask/sink";
import { addMemory, getMemory, MAX_FACTS } from "@/modules/mind/lib/ai/memory";
import { POST } from "./apply/route";
import * as money from "@/modules/money/store";
import { homeSettings, pushSubscriptions } from "@/modules/home/db/schema";
import { listSkills } from "@/modules/home/store";
import { matchExercise } from "@/modules/body/lib/plan/match";
import { sessionsBetween } from "@/modules/body/lib/plan/store";
import { settingFrom } from "./changes";
import { askTools } from "./tools";

const EXERCISES = [["BENCH_PRESS", "BARBELL_BENCH_PRESS", "Bench press"], ["SQUAT", "BARBELL_BACK_SQUAT", "Back squat"], ["SQUAT", "BARBELL_FRONT_SQUAT", "Front squat"], ["PULL_UP", "PULL_UP", "Pull-up"], ["PLANK", "PLANK", "Plank"]].map(([category, exercise, label]) => ({ category, exercise, label }));
const PLANNING = {
  today: "2026-12-28",
  name: null,
  garmin: [],
  done: [],
  readiness: null,
  load: { longest_run_km: null, longest_run_min: null, run_km: [0, 0, 0, 0], easy_share: null, sets: {}, usual_sets: {}, one_rep_max: {}, hrv: null, resting_hr: null, sleep_h: null },
  race: null,
  exercises: EXERCISES.map((e) => ({ ...e, part: null, bodyweight: false, last_reps: 5, last_weight_kg: 60 })),
  about: [],
};
vi.mock("@/modules/body/lib/plan/planner", async (original) => {
  const { changesFrom } = await import("@/modules/body/lib/plan/rules");
  return {
    ...(await original<object>()),
    // What the AI would write, held to the real rules.
    propose: async (_: string, planning: typeof PLANNING) => ({
      answer: "Your chest is behind.",
      ...changesFrom(
        { answer: "x", days: [{ day: "2026-12-29", kind: "gym", title: "Push", exercises: [{ name: "Bench press", sets: 3, reps: 5, weight_kg: 90 }] }] },
        { today: planning.today, known: planning.exercises, garmin: [], now: new Map(), longest: 60, load: planning.load, readiness: null, equipment: "", days: null, events: [] },
      ),
    }),
  };
});
const [ADA, BOB, NOTE, THEIRS, SKILL] = Array.from({ length: 5 }, () => randomUUID());
const who = vi.hoisted(() => ({ id: "" }));
vi.mock("@/lib/auth", () => ({ requireUser: async () => ({ user: { id: who.id } }), getApiUser: async () => ({ user: { id: who.id } }), refuseInSample: async () => {} }));
const body = vi.hoisted(() => ({ settings: {} as Record<string, unknown>, sent: [] as { path: string; body: unknown }[] }));
vi.mock("@/lib/vitals/client", async (original) => ({
  ...(await original<object>()),
  vitals: async (path: string, { method = "GET", body: given }: { method?: string; body?: object }) => {
    if (method !== "GET") body.sent.push({ path, body: given });
    if (path === "/gym/exercises") return EXERCISES;
    if (path === "/planning") return PLANNING;
    if (path === "/garmin/status") return { connected: true };
    if (path === "/garmin/workouts") return { state: "sent", workout_id: "g1" };
    if (path.startsWith("/gym/workouts")) return method === "GET" ? { workouts: [{ date: "2026-12-27" }], more: false } : { id: "w1" };
    return Object.assign(body.settings, given);
  },
}));
vi.mock("next/server", async (original) => ({ ...(await original<object>()), after: (work: () => Promise<void>) => void work() }));
vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));
vi.mock("@/modules/mind/lib/embeddings", async (original) => ({ ...(await original<object>()), getEmbeddingsProvider: () => ({ embed: async () => [] }) }));
vi.mock("@/lib/profile/timezone", () => ({ todayFor: async () => "2026-12-28", getTimezone: async () => "Asia/Singapore" }));

beforeAll(async () => {
  await db.insert(profiles).values([{ id: ADA }, { id: BOB }]);
  await db.insert(directoryItems).values([
    { id: NOTE, userId: ADA, kind: "user_note", title: "Tides", content: "They rise." },
    { id: THEIRS, userId: BOB, kind: "user_note", title: "Private", content: "Mine." },
  ]);
  await db.insert(skills).values({ id: SKILL, userId: ADA, name: "Piano" });
});
beforeEach(() => {
  who.id = ADA;
  body.sent = [];
});
afterAll(async () => {
  await db.delete(profiles).where(inArray(profiles.id, [ADA, BOB]));
});

function setUp(question: string, areas: Parameters<typeof askTools>[0]["areas"] = []) {
  const [offers, charts]: [Offer[], AnswerChart[]] = [[], []];
  const sink = createSink();
  const tools = askTools({
    userId: ADA,
    today: "2026-12-28",
    question,
    said: question,
    known: () => "",
    areas,
    sink,
    onSources: () => {},
    onOffer: (o) => offers.push(o),
    onChart: (c) => charts.push(c),
    onAreas: () => {},
  });
  const use = (name: string, input: unknown) => tools[name].execute!(input as never, { toolCallId: "t", messages: [], context: undefined } as never) as Promise<string>;
  return { tools, sink, offers, charts, use };
}
const apply = async (offer: Offer, messageId: string = randomUUID()) =>
  (await POST(new Request("http://app/api/ask/apply", { method: "POST", body: JSON.stringify({ messageId, offer }) }))).json() as Promise<{ ok: boolean; error?: string; href?: string }>;
const notes = (title: string) => db.select().from(directoryItems).where(and(eq(directoryItems.userId, ADA), eq(directoryItems.title, title)));

it("only offers: nothing is saved until the card is tapped, and once however often it is", async () => {
  const { use, offers } = setUp("Add a task to stretch tonight");
  await use("offer_task", { text: "Stretch", due: "2026-12-28" });
  expect(offers).toMatchObject([{ action: "task", text: "Stretch" }]);
  expect(await notes("Tasks")).toHaveLength(0);

  // Kept with its answer, as Ask does.
  const [thread] = await db.insert(askThreads).values({ userId: ADA }).returning();
  const messageId = randomUUID();
  await appendMessage({ id: messageId, threadId: thread.id, role: "assistant", content: "Ready.", offers });
  const first = await apply(offers[0], messageId);
  expect(first).toMatchObject({ ok: true, href: expect.stringMatching(/^\/directory\?item=/) });
  expect(await apply(offers[0], messageId)).toEqual(first);

  const [tasks] = await notes("Tasks");
  expect(tasks.content).toBe("- [ ] Stretch (due: 2026-12-28)");
  expect(await db.select().from(directoryTasks).where(eq(directoryTasks.itemId, tasks.id))).toHaveLength(1);
  expect((await loadThread(thread.id))?.messages[0].offers).toEqual([{ ...offers[0], settled: "done", href: first.href }]);

  // The next one joins the same note.
  await use("offer_task", { text: "Run" });
  await apply(offers[1]);
  expect((await notes("Tasks"))[0].content).toBe("- [ ] Stretch (due: 2026-12-28)\n- [ ] Run");
});

it("keeps a no with the answer, and only for whoever's it is", async () => {
  const [thread] = await db.insert(askThreads).values({ userId: ADA }).returning();
  const messageId = randomUUID();
  const offer: Offer = { id: randomUUID(), action: "folder", name: "Sea" };
  await appendMessage({ id: messageId, threadId: thread.id, role: "assistant", content: "Ready.", offers: [offer, { ...offer, id: randomUUID() }] });
  who.id = BOB;
  await settleOffer({ messageId, offerId: offer.id, settled: "declined" });
  who.id = ADA;
  expect((await loadThread(thread.id))?.messages[0].offers.map((o) => o.settled)).toEqual([undefined, undefined]);
  await settleOffer({ messageId, offerId: offer.id, settled: "declined" });
  expect((await loadThread(thread.id))?.messages[0].offers.map((o) => o.settled)).toEqual(["declined", undefined]);
});

it("can't touch what belongs to someone else, whatever the card says", async () => {
  const theirs = { itemId: THEIRS, itemTitle: "Private" };
  expect(await apply({ id: randomUUID(), action: "append", text: "Hello", ...theirs })).toMatchObject({ ok: false });
  expect(await apply({ id: randomUUID(), action: "task", text: "Hello", due: null, ...theirs })).toMatchObject({ ok: false });
  expect(await apply({ id: randomUUID(), action: "move", folderId: null, folder: "Unsorted", ...theirs })).toMatchObject({ ok: false });
  await apply({ id: randomUUID(), action: "delete", ...theirs });
  const [bobs] = await db.select().from(directoryItems).where(eq(directoryItems.id, THEIRS));
  expect(bobs.content).toBe("Mine.");
});

it("offers changes only to items it was shown, and tidying only when the library is the subject", async () => {
  const { use, sink, offers, tools } = setUp("Move my tides note to Sea");
  expect(await use("offer_addition", { source: 7, text: "More" })).toMatch(/isn't one/);
  const n = sink.item({ itemId: NOTE, title: "Tides", kind: "user_note", score: 1, text: "They rise." });
  await use("offer_addition", { source: n, text: "They fall." });
  expect(offers).toMatchObject([{ action: "append", itemId: NOTE, itemTitle: "Tides" }]);
  await apply(offers[0]);
  expect((await notes("Tides"))[0].content).toBe("They rise.\n\nThey fall.");
  expect(await use("offer_move", { source: n, folder: "Sea" })).toMatch(/no folder called that/);
  expect(tools).toHaveProperty("offer_delete");
  expect(setUp("How did I sleep?").tools).not.toHaveProperty("offer_delete");
});

it("remembers and forgets with a tap, up to a point", async () => {
  const { use, offers } = setUp("Remember that I train in the morning");
  await use("offer_remember", { fact: "Trains in the morning." });
  expect(await getMemory(ADA)).toEqual([]);
  await apply(offers[0]);
  expect(await getMemory(ADA)).toMatchObject([{ fact: "Trains in the morning." }]);
  await use("offer_forget", { fact: "trains in the morning." });
  await apply(offers[1]);
  expect(await getMemory(ADA)).toEqual([]);
  expect(await use("offer_forget", { fact: "Likes tea" })).toMatch(/nothing to forget/);

  await db.insert(askMemory).values(Array.from({ length: MAX_FACTS }, (_, i) => ({ userId: ADA, fact: `Fact ${i}` })));
  expect(await addMemory(ADA, "One more")).toMatchObject({ ok: false, error: expect.stringContaining("Delete one") });
  expect(await addMemory(ADA, "FACT 3")).toMatchObject({ ok: true });
});

it("logs practice on top of the day's, and draws it by week", async () => {
  const { use, offers, charts } = setUp("I played piano for 30 minutes");
  expect(await use("offer_practice", { skill: "Violin", minutes: 30 })).toContain("Piano");
  expect(await use("offer_practice", { skill: "piano", minutes: 30, day: "2026-11-01" })).toMatch(/last 7 days/);
  await use("offer_practice", { skill: "piano", minutes: 30 });
  await apply(offers[0]);
  await apply({ ...offers[0], id: randomUUID() });
  const [day] = await db.select().from(skillCheckins).where(eq(skillCheckins.skillId, SKILL));
  expect(day).toMatchObject({ day: "2026-12-28", minutes: 60, corrected: true });

  expect(await use("show_chart", { chart: "practice", of: "Piano" })).toMatch(/isn't enough/);
  await db.insert(skillCheckins).values({ userId: ADA, skillId: SKILL, day: "2026-12-10", minutes: 45 });
  await use("show_chart", { chart: "practice", of: "Piano" });
  expect(charts).toMatchObject([{ title: "Piano by week", area: "skills", bars: true }]);
  expect(charts[0].points.map((p) => p.value)).toEqual([0, 0, 0, 0, 0, 45, 0, 60]);
  expect(charts[0].points.at(-1)).toMatchObject({ name: "Last 7 days", label: "1h" });
});

it("draws nothing about money, and can't ask to read it, unless the question is about money", async () => {
  const { use, tools, charts } = setUp("How did I sleep?", ["body"]);
  expect(await use("show_chart", { chart: "spending" })).toMatch(/isn't about money/);
  expect(charts).toEqual([]);
  expect(tools.look_at.description).not.toContain("money");
  expect(await use("look_at", { areas: ["skills"] })).toContain("Piano");
});

it("changes the training plan with the same limits, once it's tapped", async () => {
  const { use, offers } = setUp("Push tomorrow");
  expect(await use("offer_training", { request: "Push tomorrow" })).toContain("Your chest is behind.");
  expect(offers[0]).toMatchObject({ action: "training", title: "Push, tomorrow", garmin: true });
  expect((offers[0] as { detail: string }).detail).toBe("Tomorrow: Push, 13m\nBench press 3 × 5 · 62.5 kg, 3 min rest");
  expect(await sessionsBetween(ADA, "2026-12-28", "2027-01-10")).toEqual([]);
  expect(await apply(offers[0])).toMatchObject({ ok: true, href: "/body/plan" });
  expect(await sessionsBetween(ADA, "2026-12-28", "2027-01-10")).toMatchObject([{ day: "2026-12-29", title: "Push" }]);
  // The card said it would go to Garmin too, and it does.
  await vi.waitFor(async () => expect(await sessionsBetween(ADA, "2026-12-28", "2027-01-10")).toMatchObject([{ watch: "sent" }]));
  expect(body.sent).toMatchObject([{ path: "/garmin/workouts", body: { date: "2026-12-29", name: "Push" } }]);
  expect(await sessionsBetween(BOB, "2026-12-28", "2027-01-10")).toEqual([]);
});

it("changes the race with only what was said, and asks for what a goal can't do without", async () => {
  body.settings = { race_distance: null, race_target_s: null, race_date: null, bodyweight_kg: 71, bodyweight_source: "manual" };
  const { use, offers } = setUp("Set my race date to 14 February");
  expect(await use("offer_race", { date: "2027-02-14" })).toMatch(/needs a distance.*Ask/);
  await use("offer_race", { date: "2027-02-14", distance: "half", goal_time: "1:50:00" });
  expect(offers).toMatchObject([{ title: "Half marathon in 1:50:00, 14 Feb 2027", detail: null }]);
  expect(body.sent).toEqual([]);
  expect(await apply(offers[0])).toEqual({ ok: true, href: "/body" });
  expect(body.sent).toEqual([{ path: "/body/settings", body: { race_distance: "half", race_target_s: 6600, race_date: "2027-02-14" } }]);

  await use("offer_race", { date: "2027-03-07" });
  expect(offers[1]).toMatchObject({ title: "Half marathon in 1:50:00, 7 Mar 2027", detail: "Now: Half marathon in 1:50:00, 14 Feb 2027" });
  // A time for another distance says nothing about this one.
  expect(await use("offer_race", { distance: "10k" })).toMatch(/goal time/);
  expect(await use("offer_race", { date: "2026-02-14" })).toMatch(/over/);

  await use("offer_weight", { kg: 70.04 });
  expect(offers[2]).toMatchObject({ title: "70 kg", detail: "Now: 71 kg", kg: 70 });
  body.settings.bodyweight_source = "scale";
  expect(await use("offer_weight", { kg: 70 })).toMatch(/scale/);
});

it("logs a gym session in the app's own exercises, and asks rather than guesses", async () => {
  body.sent = [];
  const { use, offers } = setUp("Log my workout");
  expect(await use("offer_workout", { exercises: [{ name: "squat", sets: 3, reps: 5 }] })).toMatch(/Not known.*Back squat, Front squat/);
  await use("offer_workout", { day: "2026-12-27", name: "Push", exercises: [{ name: "bench press", sets: 2, reps: 8, weight_kg: 60 }, { name: "Planks", sets: 1, seconds: 60 }] });
  expect(offers[0]).toMatchObject({ title: "Push, 27 Dec 2026", detail: "Bench press: 2 × 8 at 60 kg\nPlank: 1 × 1m\nYou already have a gym session on this day. This adds another." });
  expect(await apply(offers[0])).toEqual({ ok: true, href: "/body/gym/w1" });
  expect(body.sent).toMatchObject([{ path: "/gym/workouts", body: { date: "2026-12-27", sets: [{ exercise: "BARBELL_BENCH_PRESS", reps: 8 }, { reps: 8 }, { exercise: "PLANK", reps: null, duration_s: 60 }] } }]);
  expect(matchExercise(EXERCISES, "pull ups")?.label).toBe("Pull-up");
  expect(matchExercise(EXERCISES, "press")?.label).toBe("Bench press");
});

it("writes down a payment once, and tells the model nothing about the account", async () => {
  const { use, offers } = setUp("Lunch was $12 at Corner Cafe");
  expect(await use("offer_payment", { amount: 12, place: "Corner Cafe" })).toMatch(/no account/);
  const account = await money.createAccount(ADA, { name: "Secret savings", kind: "cash", currency: "SGD", last4: [] }, 0, "2026-01-01");
  const said = await use("offer_payment", { amount: 12, place: "Corner Cafe", category: "food & drink" });
  expect(said).not.toContain("Secret");
  expect(offers[0]).toMatchObject({ title: "$12.00 to Corner Cafe", detail: "28 Dec 2026 · Food & drink · Secret savings", amount: -12 });
  expect(await use("offer_payment", { amount: 12, currency: "USD", place: "Corner Cafe" })).toMatch(/what it came to in SGD/);
  const done = await apply(offers[0]);
  expect(done.href).toMatch(/^\/money\/transactions\/.{36}$/);
  expect((await money.listTransactions(ADA, {})).transactions).toMatchObject([{ merchant: "Corner Cafe", amount: -12, accountId: account }]);
  expect(await apply({ ...offers[0], id: randomUUID() })).toMatchObject({ ok: false, error: expect.stringContaining("already have $12.00") });
  // Bob's tap can't reach Ada's account.
  who.id = BOB;
  expect(await apply({ ...offers[0], id: randomUUID() })).toMatchObject({ ok: false });
});

it("changes a budget for a month or for good, and adds a savings goal", async () => {
  const { use, offers } = setUp("Lower my budget");
  const food = async () => (await money.loadBudgets(ADA, "2026-12-28")).rows.find((r) => r.name === "Food & drink")!;
  expect(await use("offer_budget", { category: "Food & drink", change: -50 })).toMatch(/no budget to change/);
  await use("offer_budget", { category: "food & drink", amount: 400 });
  expect(offers[0]).toMatchObject({ title: "$400.00 for Food & drink", detail: "Every month · No budget yet", month: null });
  await apply(offers[0]);
  await use("offer_budget", { category: "food & drink", change: -50 });
  expect(offers[1]).toMatchObject({ title: "$350.00 for Food & drink", detail: "In December only · Now: $400.00" });
  await apply(offers[1]);
  expect(await food()).toMatchObject({ usual: 400, changes: [-50, 0] });

  await use("offer_savings_goal", { name: "Trip", target: 3000, due: "2027-06-01" });
  expect(await apply(offers[2])).toEqual({ ok: true, href: "/money" });
  expect(await money.listGoals(ADA, "2026-12-28")).toMatchObject([{ name: "Trip", target: 3000, saved: 0 }]);
});

it("starts a skill, confirms the day and sets when messages come", async () => {
  const { use, offers } = setUp("Start tracking running");
  await use("offer_skill", { name: "Running", activities: ["running"] });
  await apply(offers[0]);
  expect(await listSkills(ADA)).toMatchObject([{ name: "Piano" }, { name: "Running", sources: { activities: ["running"] } }]);
  expect(await use("offer_skill", { name: "running" })).toMatch(/already/);

  await use("offer_checkin", {});
  expect(offers[1]).toMatchObject({ title: "Confirm 28 Dec 2026", detail: "Piano 1h" });
  await apply(offers[1]);
  expect(await use("offer_checkin", {})).toMatch(/confirmed already/);

  expect(await use("offer_message", { message: "morning", on: true, time: "7:10" })).toMatch(/Notifications/);
  await db.insert(pushSubscriptions).values({ userId: ADA, endpoint: `https://push.test/${ADA}`, p256dh: "k", auth: "a" });
  await use("offer_message", { message: "morning", on: true, time: "7:10" });
  expect(offers[2]).toMatchObject({ title: "Morning message at 7:00 am", minutes: 420 });
  await apply(offers[2]);
  expect(await db.select().from(homeSettings).where(eq(homeSettings.userId, ADA))).toMatchObject([{ morningMinutes: 420 }]);
});

it("ticks off the one task that is meant", async () => {
  const { use, offers } = setUp("I finished the run task");
  for (const text of ["Book the ferry", "Book the hotel"]) await apply({ id: randomUUID(), action: "task", text, due: null });
  expect(await use("offer_finish_task", { task: "book" })).toMatch(/More than one fits.*Book the ferry; Book the hotel/);
  await use("offer_finish_task", { task: "ferry" });
  expect(offers).toMatchObject([{ title: "Book the ferry", detail: "In Tasks" }]);
  expect(await apply(offers[0])).toMatchObject({ ok: true });
  expect((await notes("Tasks"))[0].content).toContain("- [x] Book the ferry\n- [ ] Book the hotel");
  who.id = BOB;
  expect(await apply({ ...offers[0], id: randomUUID() })).toMatchObject({ ok: false });
});

it("knows a setting by how people say it", () => {
  expect(settingFrom("light_or_dark", "Dark", "system")).toEqual({ value: "dark", label: "Dark" });
  expect(settingFrom("text_size", "bigger", 100)).toEqual({ value: 110, label: "110%" });
  expect(settingFrom("text_size", "400%", 100)).toMatchObject({ value: 130 });
  expect(settingFrom("symbol_art", "off", true)).toEqual({ value: false, label: "off" });
  expect(settingFrom("palette", "neon", "ocean")).toMatchObject({ choose: expect.stringContaining("Forest") });
});
