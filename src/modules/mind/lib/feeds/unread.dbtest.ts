import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { articles, feeds } from "@/modules/mind/db/schema";
import { getUnreadCounts } from "@/modules/mind/lib/rss/sync";
import { UNREAD_DAYS } from "./unread";

const IDA = randomUUID();
beforeAll(() => db.insert(profiles).values({ id: IDA }));
afterAll(() => db.delete(profiles).where(eq(profiles.id, IDA)));

it("counts what came in lately and wasn't read, and changes nothing that's older", async () => {
  const [feed] = await db.insert(feeds).values({ userId: IDA, title: "Site", url: "https://example.com/unread" }).returning();
  const ago = (days: number) => new Date(Date.now() - days * 86_400_000);
  const base = { userId: IDA, feedId: feed.id };
  await db.insert(articles).values([
    { ...base, guid: "new", title: "New", url: "https://example.com/n", publishDate: ago(1), createdAt: ago(1) },
    { ...base, guid: "read", title: "Read", url: "https://example.com/r", publishDate: ago(1), createdAt: ago(1), readStatus: "read" },
    { ...base, guid: "old", title: "Old", url: "https://example.com/o", publishDate: ago(UNREAD_DAYS + 1), createdAt: ago(UNREAD_DAYS + 1) },
  ]);
  expect((await getUnreadCounts(IDA)).perFeed).toEqual({ [feed.id]: 1 });
  const [old] = await db.select().from(articles).where(eq(articles.guid, "old"));
  expect(old.readStatus).toBe("unread");
});
