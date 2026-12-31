import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import * as store from "./store";

const [ADA, BOB] = [randomUUID(), randomUUID()];

beforeAll(async () => {
  await db.insert(profiles).values([{ id: ADA }, { id: BOB }]);
});
afterAll(async () => {
  await db.delete(profiles).where(inArray(profiles.id, [ADA, BOB]));
});

describe("the highest rank shown", () => {
  it("never goes down, except for another group of people", async () => {
    await store.saveSettings(ADA, { birthYear: 1990, sex: "female" });
    await store.saveSettings(BOB, { birthYear: 1980, sex: "male" });
    await store.seeRank(ADA, 20);
    await store.seeRank(ADA, 19);
    expect(await store.getSettings(ADA)).toMatchObject({ birthYear: 1990, sex: "female", rankSeen: 20 });
    expect((await store.getSettings(BOB)).rankSeen).toBeNull();
    await store.saveSettings(ADA, { birthYear: 1991, rankSeen: null });
    expect((await store.getSettings(ADA)).rankSeen).toBeNull();
  });
});
