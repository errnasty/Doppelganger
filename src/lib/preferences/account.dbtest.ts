import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles, userSettings } from "@/lib/db/schema";
import { savePreferences } from "./account";
import { parsePreferences } from "./schema";

const [ADA, BOB] = [randomUUID(), randomUUID()];
const record = (palette: string, updatedAt: number) => ({ version: 1, updatedAt, preferences: parsePreferences({ appearance: { palette } }) });
const settingsOf = async (id: string) => (await db.select().from(userSettings).where(eq(userSettings.userId, id)))[0]?.settings;

beforeAll(async () => {
  await db.insert(profiles).values([{ id: ADA }, { id: BOB }]);
});
afterAll(async () => {
  await db.delete(profiles).where(inArray(profiles.id, [ADA, BOB]));
});

it("keeps the newest record, beside the account's other settings", async () => {
  await db.insert(userSettings).values({ userId: ADA, settings: { interests: ["rowing"] } });
  expect((await savePreferences(ADA, record("ocean", 100))).preferences.appearance.palette).toBe("ocean");
  // An older change arriving late gets the newer one back.
  expect((await savePreferences(ADA, record("mono", 50))).preferences.appearance.palette).toBe("ocean");
  expect((await savePreferences(ADA, record("forest", 200))).preferences.appearance.palette).toBe("forest");
  expect(await settingsOf(ADA)).toMatchObject({ interests: ["rowing"], preferences: { updatedAt: 200 } });
  expect(await settingsOf(BOB)).toBeUndefined();
});

it("doesn't let a clock that runs ahead shut out other devices", async () => {
  await savePreferences(BOB, record("ocean", Date.now() + 86_400_000));
  await new Promise((r) => setTimeout(r, 1100));
  expect((await savePreferences(BOB, record("mono", Date.now()))).preferences.appearance.palette).toBe("mono");
});
