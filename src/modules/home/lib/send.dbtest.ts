import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { addDays, dayIn } from "@/lib/days";
import { homeSettings, pushMessages } from "@/modules/home/db/schema";
import * as store from "@/modules/home/store";
import { sendReminders, type Note } from "./push";
import { sendMessages } from "./send";

const [ADA, BOB] = [randomUUID(), randomUUID()];
const TODAY = dayIn("Asia/Singapore");
/** That time of a day in Singapore. */
const at = (time: string, day = TODAY) => new Date(`${day}T${time}:00+08:00`);

let sent: { user: string; note: Note }[] = [];
let asked: string[] = [];
let body: { morning: object; activities: object[] };
const reach = (works = true) => async (user: string, _keys: unknown, note: Note) => {
  if (user === ADA || user === BOB) sent.push({ user, note });
  return works ? 1 : 0;
};
const ask = (async (user: string, path: string) => {
  if (user === ADA) asked.push(path.split("?")[0]);
  if (path === "/morning") return body.morning;
  return path === "/sync/today" ? { state: "fetched" } : { activities: user === ADA ? body.activities : [] };
}) as unknown as NonNullable<Parameters<typeof sendMessages>[1]>["ask"];
const go = (now: Date, works = true) => sendMessages(now, { ask, send: reach(works) });
const run = (id: string, started: Date, minutes = 45, type = "running") => ({
  id, type, date: TODAY, name: "Run", started_at: started.toISOString(), seconds: minutes * 60, duration: `${minutes}m`, distance: "8.0 km", avg_hr: null,
});

beforeAll(async () => {
  vi.stubEnv("VAPID_PUBLIC_KEY", "p");
  vi.stubEnv("VAPID_PRIVATE_KEY", "k");
  vi.stubEnv("VAPID_SUBJECT", "https://example.com");
  vi.stubEnv("VITALS_API_URL", "http://vitals.test");
  await db.insert(profiles).values([{ id: ADA, timezone: "Asia/Singapore" }, { id: BOB, timezone: "Asia/Singapore" }]);
  for (const id of [ADA, BOB]) await store.addDevice(id, { endpoint: `https://push.test/${id}`, p256dh: "x", auth: "x" });
});
beforeEach(async () => {
  [sent, asked] = [[], []];
  body = { morning: { date: TODAY, readiness: 82, readiness_coming: false, workouts: [] }, activities: [] };
  await db.delete(pushMessages).where(inArray(pushMessages.userId, [ADA, BOB]));
  await db.delete(homeSettings).where(inArray(homeSettings.userId, [ADA, BOB]));
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await db.delete(profiles).where(inArray(profiles.id, [ADA, BOB]));
});

it("sends the morning once, at its time, only to whoever wants it", async () => {
  await store.saveSettings(ADA, { morningMinutes: 8 * 60 });
  await store.saveSettings(BOB, { reminderMinutes: 21 * 60 });
  await go(at("07:55"));
  expect(sent).toHaveLength(0);
  await go(at("08:00"), false);
  await go(at("08:05"));
  await go(at("08:10"));
  expect(sent.map((s) => [s.user, s.note.title])).toEqual([[ADA, "Ready to train: 82"], [ADA, "Ready to train: 82"]]);
});

it("waits an hour for last night's figures, then goes without", async () => {
  await store.saveSettings(ADA, { morningMinutes: 8 * 60 });
  body.morning = { date: TODAY, readiness: null, readiness_coming: true, workouts: [{ date: TODAY, name: "Easy run", type: "running", distance: "6.0 km", duration: null, rest: false, race: false, activity_id: null }] };
  await go(at("08:30"));
  expect(sent).toHaveLength(0);
  await go(at("09:00"));
  expect(sent[0].note.body).toBe("Easy run, 6.0 km is on your plan.");
});

it("has the result of a new activity, looking once an hour and never at night", async () => {
  const skill = await store.saveSkill(ADA, null, { name: "Running", sources: { activities: [], tagIds: [] } }, []);
  await store.saveSettings(ADA, { trainingResult: true });
  body.activities = [run("old", at("01:00")), run("walk", at("17:00"), 40, "walking"), run("new", at("18:00")), run("short", at("18:50"), 3)];
  await go(at("02:00"));
  expect(asked).toEqual([]);
  await go(at("19:00"));
  expect(asked[0]).toBe("/sync/today");
  expect(sent.map((s) => s.note.url)).toEqual(["/body/activities/new"]);
  asked = [];
  await go(at("19:05"));
  expect(asked).toEqual([]);
  await go(at("20:00"));
  expect(sent).toHaveLength(1);
  await store.archiveSkill(ADA, skill);
});

it("sends two a day at most, and the evening reminder gives way", async () => {
  const skill = await store.saveSkill(ADA, null, { name: "Guitar", sources: { activities: [], tagIds: [] } }, []);
  await store.saveSettings(ADA, { morningMinutes: 8 * 60, trainingResult: true, reminderMinutes: 21 * 60 });
  await go(at("08:00"));
  body.activities = [run("one", at("18:00"))];
  await go(at("19:00"));
  body.activities = [run("one", at("18:00")), run("two", at("19:30"))];
  await go(at("20:30"));
  await sendReminders(at("21:00"), reach());
  expect(sent.map((s) => s.note.tag)).toEqual(["morning", "activity"]);
  await sendReminders(at("21:00", addDays(TODAY, 1)), reach());
  expect(sent.at(-1)!.note.tag).toBe("check-in");
  await store.archiveSkill(ADA, skill);
});

it("sums up the week on Sunday evening only", async () => {
  const sunday = addDays(TODAY, -new Date(`${TODAY}T00:00:00Z`).getUTCDay());
  const skill = await store.saveSkill(ADA, null, { name: "Cello", sources: { activities: [], tagIds: [] } }, []);
  await store.storeDetected(ADA, addDays(sunday, -7), TODAY, new Map([[skill, new Map([[addDays(sunday, -1), 90]])]]));
  await store.saveSettings(ADA, { weekMessage: true });
  await go(at("18:00", addDays(sunday, -1)));
  await go(at("17:55", sunday));
  expect(sent).toHaveLength(0);
  await go(at("18:00", sunday));
  await go(at("18:05", sunday));
  expect(sent).toHaveLength(1);
  expect(sent[0].note).toMatchObject({ title: "Your week: 1h 30m of practice", url: "/home/week" });
});

it("bothers nobody without a device, nor their watch", async () => {
  await store.saveSettings(ADA, { morningMinutes: 8 * 60, trainingResult: true });
  const { pushSubscriptions } = await import("@/modules/home/db/schema");
  await db.delete(pushSubscriptions).where(eq(pushSubscriptions.userId, ADA));
  await go(at("08:00"));
  expect([sent, asked]).toEqual([[], []]);
});
