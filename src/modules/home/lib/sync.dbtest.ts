import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { dayIn } from "@/lib/days";
import * as store from "@/modules/home/store";
import { countHours } from "./sync";

// A Vitals that starts on UTC, with one run at 6 in the morning in Singapore.
const calls: string[] = [];
let timezone = "UTC";
const run = new Date(`${dayIn("Asia/Singapore")}T06:00:00+08:00`);
vi.mock("@/lib/vitals/client", () => ({
  vitalsConfigured: () => true,
  vitals: async (path: string, options: { method?: string; body?: { timezone: string } }) => {
    calls.push(`${options.method ?? "GET"} ${path.split("?")[0]}`);
    if (path.startsWith("/activities")) {
      return { activities: [{ date: dayIn(timezone, run), type: "running", seconds: 1800 }] };
    }
    if (options.method === "PUT") timezone = options.body!.timezone;
    return { timezone };
  },
}));

const ADA = randomUUID();
beforeAll(async () => {
  await db.insert(profiles).values({ id: ADA, timezone: "Asia/Singapore" });
});
afterAll(async () => {
  await db.delete(profiles).where(eq(profiles.id, ADA));
});

it("tells Vitals the timezone before counting, so an early run lands on its own day", async () => {
  await store.saveSkill(ADA, null, { name: "Running", sources: { activities: ["running"], tagIds: [] } }, []);
  await countHours(ADA);
  // Asked at once, and again after the timezone was put right.
  expect(calls).toEqual(["GET /body/settings", "GET /activities", "PUT /body/settings", "GET /activities"]);
  const { rows } = await store.getDay(ADA, dayIn("Asia/Singapore"));
  expect(rows[0].minutes).toBe(30);

  calls.length = 0;
  await countHours(ADA);
  expect(calls).toEqual(["GET /body/settings", "GET /activities"]);
});
