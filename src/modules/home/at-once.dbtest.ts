import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { addDays, dayIn } from "@/lib/days";
import { homeSettings, masterySkills, pushMessages, skillCheckins } from "@/modules/home/db/schema";
import { sayOnce } from "@/modules/home/lib/push";
import * as store from "@/modules/home/store";

// One person on two devices, or the app's own jobs, at the same moment.
// Each of these went wrong before it was fixed: see docs/many-people.md.

const ADA = randomUUID();
const TODAY = dayIn("UTC");

beforeAll(async () => {
  vi.stubEnv("VAPID_PUBLIC_KEY", "p");
  vi.stubEnv("VAPID_PRIVATE_KEY", "k");
  vi.stubEnv("VAPID_SUBJECT", "https://example.com");
  await db.insert(profiles).values({ id: ADA });
});
beforeEach(async () => {
  for (const table of [masterySkills, pushMessages, homeSettings]) await db.delete(table).where(inArray(table.userId, [ADA]));
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await db.delete(profiles).where(eq(profiles.id, ADA));
});

it("counts hours on one device while the day is confirmed on another", async () => {
  const skills: string[] = [];
  for (let n = 0; n < store.MAX_SKILLS; n++) skills.push(await store.saveSkill(ADA, null, { name: `Skill ${n}`, sources: { activities: [], tagIds: [] } }, []));
  const days = Array.from({ length: store.EDITABLE_DAYS + 1 }, (_, n) => addDays(TODAY, -n));
  const from = days.at(-1)!;
  const problems: string[] = [];
  const noting = (work: Promise<unknown>) => work.catch((err) => problems.push(String(err.cause ?? err)));
  for (let round = 0; round < 25; round++) {
    // What the watch and the library say changes between the two looks.
    const found = (odd: number) => new Map(skills.map((id, n) => [id, new Map(days.filter((_, d) => (n + d) % 2 === odd).map((day) => [day, 30 + round]))]));
    await Promise.all([
      noting(store.storeDetected(ADA, from, TODAY, found(0))),
      ...days.slice(0, 3).map((day) => noting(store.confirmDay(ADA, day, TODAY, new Map(skills.map((id) => [id, 45 + round]))))),
      noting(store.storeDetected(ADA, from, TODAY, found(1))),
    ]);
  }
  expect(problems).toEqual([]);
  // What they typed on those days is what's kept.
  const kept = await db.select().from(skillCheckins).where(eq(skillCheckins.userId, ADA));
  expect(kept.filter((r) => days.slice(0, 3).includes(r.day) && r.minutes !== 45 + 24)).toEqual([]);
}, 60_000);

it("never sends a third message in a day, when several jobs have one", async () => {
  const sent: string[] = [];
  const send = async (_: string, __: unknown, note: { tag: string }) => {
    await new Promise((done) => setTimeout(done, 20));
    return sent.push(note.tag);
  };
  const note = (tag: string) => ({ title: tag, body: tag, url: "/home", tag, hours: 1 });
  const kinds = ["morning", "activity", "week", "check-in"] as const;
  await Promise.all(kinds.map((kind) => sayOnce({ userId: ADA, kind, key: TODAY, day: TODAY }, note(kind), send)));
  expect(sent).toHaveLength(2);
});
