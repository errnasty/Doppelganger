import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles, visits } from "@/lib/db/schema";
import { addDays, dayIn, mondayOf } from "@/lib/days";
import { noteVisit, pruneVisits, setCountTabs } from "./store";

const [ADA, BOB] = [randomUUID(), randomUUID()];
const of = (id: string) => db.select({ week: visits.week, tabs: visits.tabs }).from(visits).where(eq(visits.userId, id));
const WEEK = mondayOf(dayIn("Asia/Singapore"));

beforeAll(async () => {
  await db.insert(profiles).values([{ id: ADA }, { id: BOB }]);
});
afterAll(async () => {
  await db.delete(profiles).where(inArray(profiles.id, [ADA, BOB]));
});

it("keeps one line a week with each tab once, and only that person's", async () => {
  for (const tab of ["home", "money", "home"] as const) await noteVisit(ADA, tab);
  expect(await of(ADA)).toEqual([{ week: WEEK, tabs: ["home", "money"] }]);
  expect(await of(BOB)).toEqual([]);
});

it("forgets the tabs of someone who doesn't want them counted, and counts no more", async () => {
  await noteVisit(BOB, "body");
  await setCountTabs(ADA, false);
  await noteVisit(ADA, "mind");
  expect(await of(ADA)).toEqual([{ week: WEEK, tabs: [] }]);
  expect(await of(BOB)).toEqual([{ week: WEEK, tabs: ["body"] }]);
  await setCountTabs(ADA, true);
  await noteVisit(ADA, "mind");
  expect(await of(ADA)).toEqual([{ week: WEEK, tabs: ["mind"] }]);
});

it("takes no tab the app doesn't have", async () => {
  await expect(noteVisit(BOB, "elsewhere" as "home")).rejects.toThrow();
});

it("forgets weeks after twelve", async () => {
  await db.insert(visits).values([{ userId: BOB, week: addDays(WEEK, -7 * 14) }, { userId: BOB, week: addDays(WEEK, -7 * 10) }]);
  await pruneVisits();
  expect((await of(BOB)).map((v) => v.week).sort()).toEqual([addDays(WEEK, -70), WEEK]);
});
