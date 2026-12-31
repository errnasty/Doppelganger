import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { inArray, like } from "drizzle-orm";
import { db } from "@/lib/db";
import { people, profiles } from "@/lib/db/schema";
import { problems } from "@/lib/problems/db";
import { errorCounts, everyoneElse, failingMost } from "./store";

const [OWNER, ADA, SAMPLE, OUT] = Array.from({ length: 4 }, () => randomUUID());
const IDS = [OWNER, ADA, SAMPLE, OUT];

beforeAll(async () => {
  vi.stubEnv("ALLOWED_EMAILS", "owner@admin.test,named@admin.test,owner@admin.test");
  await db.insert(profiles).values([
    { id: OWNER, email: "owner@admin.test", displayName: "Owner" },
    { id: ADA, email: "Ada@admin.test", displayName: "Ada" },
    // Taken out again: no longer anyone's business.
    { id: OUT, email: "out@admin.test", displayName: "Out" },
  ]);
  await db.insert(profiles).values({ id: SAMPLE, email: "ada@admin.test", displayName: "Sam Sample", sampleOf: ADA });
  await db.insert(people).values([{ email: "ada@admin.test", letInAt: new Date("2026-12-01T00:00:00Z") }, { email: "asking@admin.test" }]);
  const failed = (userId: string, days: number) => ({ userId, at: new Date(Date.now() - days * 86_400_000), code: "x", place: "Admin test: a part", message: "Private words", version: "1" });
  await db.insert(problems).values([failed(ADA, 1), failed(ADA, 10), failed(OWNER, 1)]);
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await db.delete(problems).where(inArray(problems.userId, IDS));
  await db.delete(people).where(like(people.email, "%@admin.test"));
  await db.delete(profiles).where(inArray(profiles.id, IDS));
});

it("lists who was let in, without the owner, their samples or anyone waiting", async () => {
  const mine = (await everyoneElse()).filter((p) => p.email.endsWith("@admin.test"));
  expect(mine).toEqual([
    { email: "named@admin.test", name: "named@admin.test", userId: null, invitedOn: null, joinedOn: null },
    { email: "ada@admin.test", name: "Ada", userId: ADA, invitedOn: "2026-12-01", joinedOn: expect.any(String) },
  ]);
});

it("counts errors and says where, never what they said", async () => {
  expect((await errorCounts()).get(ADA)).toEqual({ week: 1, month: 2 });
  const part = (await failingMost("Asia/Singapore", 1000)).find((f) => f.place === "Admin test: a part")!;
  expect(part).toMatchObject({ times: 3, people: 2 });
  expect(JSON.stringify(part)).not.toContain("Private");
});
