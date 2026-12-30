import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { articles, feeds } from "@/modules/mind/db/schema";
import { computeTrendingForUser } from "./compute";

const IDA = randomUUID();
beforeAll(() => db.insert(profiles).values({ id: IDA }));
afterAll(() => db.delete(profiles).where(eq(profiles.id, IDA)));

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000);
const byGuid = async () => Object.fromEntries((await db.select().from(articles).where(eq(articles.userId, IDA))).map((a) => [a.guid, a]));

it("keeps a story together as it grows, and passes over new copies of one that's been read", async () => {
  const [one, two, three] = await db
    .insert(feeds)
    .values(["one", "two", "three"].map((n) => ({ userId: IDA, title: n, url: `https://example.com/${n}` })))
    .returning();
  const add = (feedId: string, guid: string, title: string, hours: number, more = {}) =>
    db.insert(articles).values({ userId: IDA, feedId, guid, title, url: `https://example.com/${guid}`, publishDate: ago(hours), ...more });
  await add(one.id, "a", "Harbour bridge closes for urgent repairs", 47);
  await add(two.id, "b", "Harbour bridge closes for urgent repairs", 20);
  await add(two.id, "other", "Local bakery wins national prize", 3);
  await computeTrendingForUser(IDA);
  const first = await byGuid();
  expect(first.a.clusterId).toBe(first.b.clusterId);
  expect(first.other.clusterId).not.toBe(first.a.clusterId);

  // One leaves the two days that are compared, one is read, and more copies arrive.
  await db.update(articles).set({ publishDate: ago(60) }).where(eq(articles.id, first.a.id));
  await db.update(articles).set({ readStatus: "read" }).where(eq(articles.id, first.b.id));
  await add(three.id, "c", "Harbour bridge closes for urgent repairs", 1);
  await add(one.id, "kept", "Harbour bridge closes for urgent repairs", 1, { starred: true });
  await computeTrendingForUser(IDA);
  const then = await byGuid();
  expect([then.b.clusterId, then.c.clusterId]).toEqual([first.a.clusterId, first.a.clusterId]);
  expect([then.c.readStatus, then.kept.readStatus, then.other.readStatus]).toEqual(["read", "unread", "unread"]);

  // Marked unread by hand, it stays that way.
  await db.update(articles).set({ readStatus: "unread" }).where(eq(articles.id, then.c.id));
  await computeTrendingForUser(IDA);
  expect((await byGuid()).c.readStatus).toBe("unread");
});
