import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { healthKeys } from "./db/schema";
import { deliver, inParts, keyOwner, makeHealthKey, phoneLink, removeHealthKey } from "./lib/apple/phone";

const sent = vi.hoisted(() => vi.fn());
vi.mock("@/lib/vitals/client", () => ({ vitalsAsService: sent }));

const [ADA, BOB] = [randomUUID(), randomUUID()];
beforeAll(async () => void (await db.insert(profiles).values([{ id: ADA }, { id: BOB }])));
afterAll(async () => void (await db.delete(profiles).where(inArray(profiles.id, [ADA, BOB]))));

it("a key opens one person's door, and only its hash is kept", async () => {
  const [ada, bob] = [await makeHealthKey(ADA), await makeHealthKey(BOB)];
  expect([await keyOwner(ada), await keyOwner(bob)]).toEqual([ADA, BOB]);
  expect(await keyOwner("")).toBeNull();
  expect(await keyOwner(`${ada}x`)).toBeNull();
  const [row] = await db.select().from(healthKeys).where(eq(healthKeys.userId, ADA));
  expect(JSON.stringify(row)).not.toContain(ada);

  const next = await makeHealthKey(ADA);
  expect([await keyOwner(ada), await keyOwner(next)]).toEqual([null, ADA]);
  await removeHealthKey(ADA);
  expect(await keyOwner(next)).toBeNull();
  expect(await keyOwner(bob)).toBe(BOB);
});

it("a delivery is noted, and so is why one wasn't used", async () => {
  await makeHealthKey(ADA);
  expect(await phoneLink(ADA)).toEqual({ lastAt: null, problem: null });

  sent.mockResolvedValue({ days: 1, nights: 0, workouts: 0, changed: true });
  expect(await deliver(ADA, { date: "2026-03-01", steps: 100 })).toEqual({ ok: true, days: 1, nights: 0, workouts: 0 });
  expect(sent).toHaveBeenCalledWith(ADA, "/apple-health", expect.anything(), { days: [{ date: "2026-03-01", steps: 100 }], nights: [], workouts: [], finish: true });
  const { lastAt } = (await phoneLink(ADA))!;
  expect(lastAt).toBeInstanceOf(Date);

  expect((await deliver(ADA, "nonsense")).ok).toBe(false);
  expect(await phoneLink(ADA)).toEqual({ lastAt, problem: expect.stringContaining("JSON") });

  sent.mockRejectedValue(new Error("down"));
  await expect(deliver(ADA, { steps: 100 })).rejects.toThrow("down");
  expect((await phoneLink(ADA))?.problem).toContain("tries again");
});

it("a long delivery goes in parts, and an empty one goes nowhere", () => {
  const days = Array.from({ length: 401 }, (_, i) => ({ date: String(i) }));
  const parts = inParts({ days, nights: [], workouts: [] });
  expect(parts.map((p) => p.days.length)).toEqual([400, 1]);
  expect(inParts({ days: [], nights: [], workouts: [] })).toEqual([]);
});
