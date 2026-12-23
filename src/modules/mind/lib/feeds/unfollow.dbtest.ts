import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { articles, directoryItems, feeds } from "@/modules/mind/db/schema";
import { unfollow } from "./unfollow";

const [ADA, BOB, FEED, FULL, SHORT, LOOSE] = Array.from({ length: 6 }, () => randomUUID());

beforeAll(async () => {
  await db.insert(profiles).values([{ id: ADA }, { id: BOB }]);
  await db.insert(feeds).values({ id: FEED, userId: ADA, title: "Site", url: "https://example.com/feed" });
  const article = (id: string, more: object) => ({ id, userId: ADA, feedId: FEED, guid: id, title: "One", url: `https://example.com/${id}`, ...more });
  await db.insert(articles).values([
    article(FULL, { fullText: "<p>The whole story.</p><p>And its end.</p>", excerpt: "The whole" }),
    article(SHORT, { excerpt: "Only a line." }),
    article(LOOSE, { fullText: "<p>Not saved.</p>" }),
  ]);
  await db.insert(directoryItems).values([FULL, SHORT].map((id) => ({ id, userId: ADA, kind: "saved_article" as const, title: "One", articleId: id })));
});
afterAll(async () => {
  await db.delete(profiles).where(inArray(profiles.id, [ADA, BOB]));
});

it("takes the feed away and leaves what was saved readable", async () => {
  // Someone else can't, and changes nothing by trying.
  await unfollow(BOB, FEED);
  expect(await db.$count(articles, eq(articles.feedId, FEED))).toBe(3);

  await unfollow(ADA, FEED);
  expect(await db.$count(feeds, eq(feeds.userId, ADA))).toBe(0);
  const saved = await db.select().from(directoryItems).where(eq(directoryItems.userId, ADA));
  expect(Object.fromEntries(saved.map((i) => [i.id, i.content]))).toEqual({ [FULL]: "The whole story.\n\nAnd its end.", [SHORT]: "Only a line." });
});
