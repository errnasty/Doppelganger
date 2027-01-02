import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles, userSettings } from "@/lib/db/schema";
import { addDays, dayIn } from "@/lib/days";
import { DEFAULTS } from "@/lib/preferences/schema";

// Signed in as whoever the test says, looking at whichever sample the browser's cookie names.
let cookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (cookie ? { value: cookie } : undefined) }),
  headers: async () => new Headers(),
}));

// The modules' indexes bring their screens along, which this has no use for.
vi.mock("@/modules/home", async () => import("@/modules/home/sample"));
vi.mock("@/modules/mind", async () => import("@/modules/mind/sample"));
vi.mock("@/modules/money", async () => import("@/modules/money/sample"));

import { openSampleOf, sampleIdFor } from "@/lib/sample/account";
import { changeStart, getStart } from "@/lib/start/store";
/* eslint-disable no-restricted-imports -- a test may look inside the modules it fills */
import { listSkills } from "@/modules/home/store";
import { getDueCards } from "@/modules/mind/lib/activity/due";
import { getStudyHabit } from "@/modules/mind/lib/activity/habit";
import { listAccounts, listReview, loadDailyMoney, loadInvestments, loadOverview } from "@/modules/money/store";
/* eslint-enable no-restricted-imports */
import { endSample, makeSample } from "./sample";

const [ADA, BOB] = [randomUUID(), randomUUID()];
const TODAY = dayIn("Europe/Paris");

beforeAll(async () => {
  await db.insert(profiles).values([{ id: ADA, displayName: "Ada", timezone: "Europe/Paris" }, { id: BOB }]);
});
afterAll(async () => {
  await db.delete(profiles).where(inArray(profiles.id, [ADA, BOB]));
});

/** Every table that has rows of someone's, with how many. */
async function rowsOf(userId: string) {
  const tables = await db.execute<{ name: string }>(sql`
    select c.table_name as name from information_schema.columns c join information_schema.tables t using (table_schema, table_name)
    where c.table_schema = 'app' and c.column_name = 'user_id' and t.table_type = 'BASE TABLE'`);
  const found: Record<string, number> = {};
  for (const { name } of tables) {
    const [{ n }] = await db.execute<{ n: number }>(sql`select count(*)::int as n from app.${sql.identifier(name)} where user_id = ${userId}`);
    if (n) found[name] = n;
  }
  return found;
}

it("fills an account of its own, and leaves the person's alone", async () => {
  const id = await makeSample(ADA);
  expect(id).toBe(sampleIdFor(ADA));
  expect(await rowsOf(ADA)).toEqual({});

  expect((await listSkills(id)).map((s) => s.name)).toEqual(["Running", "Strength training", "Spanish"]);
  expect((await getDueCards(id)).due).toBe(8);
  expect(await getStudyHabit(id, { from: addDays(TODAY, -27), to: TODAY, timezone: "Europe/Paris" })).toMatchObject({ days: 6, books: 1 });
  const own = await listAccounts(id);
  expect(own).toHaveLength(4);

  const [overview, daily, investments, review] = await Promise.all([
    loadOverview(id, TODAY, 90),
    loadDailyMoney(id, TODAY),
    loadInvestments(id, TODAY, 90),
    listReview(id),
  ]);
  expect(overview).toBeTruthy();
  expect(daily.toSort).toBe(3);
  expect(daily.spending.allowance).toBeGreaterThan(0);
  expect(daily.investments.days.length).toBeGreaterThan(3);
  expect(investments.holdings).toHaveLength(3);
  expect(investments.value).toBeGreaterThan(5000);
  expect(JSON.stringify(review)).toContain("Lantern Market");
  // Nothing dated ahead of the person's own today.
  const [{ last }] = await db.execute<{ last: string }>(sql`select max(day)::text as last from app.transactions where user_id = ${id}`);
  expect(last <= TODAY && last >= addDays(TODAY, -3)).toBe(true);
});

it("opens only for the person it belongs to", async () => {
  cookie = sampleIdFor(ADA);
  expect(await openSampleOf(ADA)).toBe(cookie);
  expect(await openSampleOf(BOB)).toBeNull();
  // Naming someone's real account gets nowhere either.
  cookie = ADA;
  expect(await openSampleOf(ADA)).toBeNull();
  expect(await openSampleOf(BOB)).toBeNull();
  cookie = undefined;
  expect(await openSampleOf(ADA)).toBeNull();
});

it("starts over when it is opened again", async () => {
  const id = await makeSample(ADA);
  expect(await listSkills(id)).toHaveLength(3);
  expect((await getDueCards(id)).due).toBe(8);
});

it("leaves nothing behind but the look and what they learned", async () => {
  const id = sampleIdFor(ADA);
  const record = { version: 1, updatedAt: Date.now(), preferences: { ...DEFAULTS, appearance: { ...DEFAULTS.appearance, mode: "dark" as const } } };
  await db.update(userSettings).set({ settings: sql`${userSettings.settings} || ${JSON.stringify({ preferences: record })}::jsonb` }).where(eq(userSettings.userId, id));
  await changeStart(id, (s) => ({ ...s, done: ["search", "run"] }));
  await endSample(ADA);

  expect(await rowsOf(id)).toEqual({});
  expect(await db.select().from(profiles).where(eq(profiles.id, id))).toEqual([]);
  expect(Object.keys(await rowsOf(ADA))).toEqual(["user_settings"]);
  const [mine] = await db.select().from(userSettings).where(eq(userSettings.userId, ADA));
  expect(mine.settings.preferences).toMatchObject({ preferences: { appearance: { mode: "dark" } } });
  expect(await getStart(ADA)).toEqual({ on: false, done: ["search"], hints: [] });
  // The browser still has its cookie, and is back on its own data.
  cookie = id;
  expect(await openSampleOf(ADA)).toBeNull();
});

it("goes with the person when they delete their account", async () => {
  const id = await makeSample(BOB);
  await db.delete(profiles).where(eq(profiles.id, BOB));
  expect(await rowsOf(id)).toEqual({});
  await db.insert(profiles).values({ id: BOB });
});
