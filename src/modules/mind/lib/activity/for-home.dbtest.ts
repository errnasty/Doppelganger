import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { articles, dailyBriefs, directoryItems, directoryTasks, feeds, readingSessions } from "@/modules/mind/db/schema";
import { getKeptOn } from "./week";
import { getBriefForHome, getLastRead, getOpenTasks } from "./for-home";

const [ADA, BOB] = [randomUUID(), randomUUID()];
const [ARTICLE, NOTE, DONE, GONE] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];

beforeAll(async () => {
  await db.insert(profiles).values([{ id: ADA }, { id: BOB }]);
  const [feed] = await db.insert(feeds).values({ userId: ADA, title: "Site", url: "https://example.com/feed" }).returning();
  await db.insert(articles).values({ id: ARTICLE, userId: ADA, feedId: feed.id, guid: "1", title: "An article", url: "https://example.com/1" });
  await db.insert(directoryItems).values([
    { id: NOTE, userId: ADA, kind: "user_note", title: "A note" },
    { id: DONE, userId: ADA, kind: "user_note", title: "A finished note", readingStatus: "done" },
  ]);
  const read = (itemKind: "article" | "directory_item", itemId: string, day: string, hour: number, userId = ADA) => ({
    userId, itemKind, itemId, day, activeSeconds: 60, title: "As it was called then", updatedAt: new Date(`${day}T${hour}:00:00Z`),
  });
  await db.insert(readingSessions).values([
    read("directory_item", NOTE, "2026-12-19", 10),
    read("article", ARTICLE, "2026-12-20", 10),
    read("directory_item", NOTE, "2026-12-21", 10),
    read("directory_item", DONE, "2026-12-21", 11),
    read("article", GONE, "2026-12-21", 12),
    // Someone else's session can't open what is Ada's.
    read("article", ARTICLE, "2026-12-21", 13, BOB),
  ]);
  const task = (text: string, day: string | null, done = false, line = 0) => ({
    userId: ADA, itemId: NOTE, text, done, dueDate: day ? new Date(`${day}T00:00:00Z`) : null, lineIndex: line, rawLine: `- [ ] ${text}`,
  });
  await db.insert(directoryTasks).values([task("Someday", null), task("Second", "2026-12-25"), task("First", "2026-12-20"), task("Ticked", "2026-12-01", true)]);
  await db.insert(dailyBriefs).values({
    userId: ADA, fingerprint: "", promptHash: "", content: "### The lead\n\n**Something new** [1]. More about it.", generatedAt: new Date("2026-12-21T22:30:00Z"),
  });
});
afterAll(async () => {
  await db.delete(profiles).where(inArray(profiles.id, [ADA, BOB]));
});

it("gives what was read last, once each, without what's finished or gone", async () => {
  expect(await getLastRead(ADA)).toEqual([
    { id: NOTE, title: "A note", day: "2026-12-21", href: `/directory?item=${NOTE}` },
    { id: ARTICLE, title: "An article", day: "2026-12-20", href: `/feeds?article=${ARTICLE}` },
  ]);
  expect(await getLastRead(ADA, 1)).toHaveLength(1);
  expect(await getLastRead(BOB)).toEqual([]);
});

it("gives open tasks, the soonest first, and how many there are", async () => {
  const { tasks, total } = await getOpenTasks(ADA, 2);
  expect(tasks.map((t) => [t.text, t.due])).toEqual([["First", "2026-12-20"], ["Second", "2026-12-25"]]);
  expect(tasks[0]).toMatchObject({ from: "A note", href: `/directory?item=${NOTE}` });
  expect(total).toBe(3);
  expect(await getOpenTasks(BOB)).toEqual({ tasks: [], total: 0 });
});

it("dates the brief by the person's own clock", async () => {
  expect(await getBriefForHome(ADA, "Asia/Singapore")).toEqual({
    stories: [{ claim: "Something new", text: "More about it." }],
    day: "2026-12-22",
    time: "06:30",
  });
  expect((await getBriefForHome(ADA, "UTC"))!.day).toBe("2026-12-21");
  expect(await getBriefForHome(BOB, "UTC")).toBeNull();
});

it("says what was added on a day, by the clock where they are", async () => {
  const [LATE, EARLY] = [randomUUID(), randomUUID()];
  await db.insert(directoryItems).values([
    // Just past midnight on the 6th in Singapore, and still the 5th in London.
    { id: LATE, userId: BOB, kind: "saved_article", title: "Kept late", createdAt: new Date("2026-11-05T16:30:00Z") },
    { id: EARLY, userId: BOB, kind: "user_note", title: "Kept early", createdAt: new Date("2026-11-05T02:00:00Z") },
  ]);
  const on = async (day: string, zone: string) => (await getKeptOn(BOB, day, zone)).map((k) => k.title);
  expect(await on("2026-11-05", "Asia/Singapore")).toEqual(["Kept early"]);
  expect(await on("2026-11-06", "Asia/Singapore")).toEqual(["Kept late"]);
  expect(await on("2026-11-05", "Europe/London")).toEqual(["Kept early", "Kept late"]);
  expect(await getKeptOn(ADA, "2026-11-05", "Europe/London")).toEqual([]);
});
