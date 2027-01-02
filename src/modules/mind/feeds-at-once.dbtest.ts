import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { articles, dailyBriefs, directoryItems, feeds, folders, storyClusters } from "@/modules/mind/db/schema";

// Feeds being read while someone changes them, and briefs saved together: see docs/many-people.md.

const PEOPLE = Array.from({ length: 6 }, () => randomUUID());
const [ADA, BOB] = PEOPLE;
const site = vi.hoisted(() => ({ items: 1, slow: 40, open: new Map<string, number>(), most: 0, atOnce: 0, mostAtOnce: 0, asked: 0, during: null as null | (() => Promise<unknown>) }));

vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));
vi.mock("@/lib/auth", () => ({ requireUser: async () => ({ user: { id: ADA, email: `${ADA}@at-once.test` } }) }));
vi.mock("@/modules/mind/lib/embeddings/backfill", async (real) => ({ ...(await real<object>()), expireStaleArticleEmbeddings: async () => {} }));
vi.mock("@/modules/mind/lib/rss/parser", () => ({
  fetchAndParseFeed: async (url: string) => {
    const { host } = new URL(url);
    site.asked++;
    site.open.set(host, (site.open.get(host) ?? 0) + 1);
    site.most = Math.max(site.most, site.open.get(host)!);
    site.mostAtOnce = Math.max(site.mostAtOnce, ++site.atOnce);
    await new Promise((done) => setTimeout(done, site.slow));
    await site.during?.();
    site.open.set(host, site.open.get(host)! - 1);
    site.atOnce--;
    const text = "Tides come and go. ".repeat(20);
    return { title: "The site's own name", siteUrl: null, iconUrl: null, description: null, etag: `"${url}"`, lastModified: null, items: Array.from({ length: site.items }, (_, n) => ({ guid: `${url}#${n}`, url: `${url}#${n}`, title: `Story ${n}`, author: null, excerpt: text, content: text, publishDate: new Date(), imageUrl: null })) };
  },
}));

const { syncFeed, syncUserFeeds } = await import("@/modules/mind/lib/rss/sync");
const actions = await import("@/modules/mind/actions/feeds");
const { unfollow } = await import("@/modules/mind/lib/feeds/unfollow");
const { computeTrendingForUser } = await import("@/modules/mind/lib/trending/compute");
const { loadStoryMemory, saveUserBrief } = await import("@/modules/mind/lib/brief-cache");

const follow = async (userId: string, url: string, title = url) => (await db.insert(feeds).values({ userId, url, title }).returning())[0];
const feedNow = async (id: string) => (await db.select().from(feeds).where(eq(feeds.id, id)))[0];

beforeAll(async () => {
  await db.insert(profiles).values(PEOPLE.map((id) => ({ id, email: `${id}@at-once.test` })));
});
beforeEach(async () => {
  for (const table of [directoryItems, feeds, folders, dailyBriefs, storyClusters]) await db.delete(table).where(inArray(table.userId, PEOPLE));
  Object.assign(site, { items: 1, slow: 40, most: 0, atOnce: 0, mostAtOnce: 0, asked: 0, during: null });
  site.open.clear();
});
afterAll(async () => {
  await db.delete(profiles).where(inArray(profiles.id, PEOPLE));
});

describe("a feed that is being read", () => {
  it("keeps the name it's given meanwhile", async () => {
    const feed = await follow(ADA, "https://news.test/feed");
    site.during = () => actions.renameFeedAction(feed.id, "Ada's name for it");
    await syncFeed(feed.id, ADA);
    expect((await feedNow(feed.id)).title).toBe("Ada's name for it");
  });

  it("puts what it brings into the folder it was moved to meanwhile", async () => {
    const feed = await follow(ADA, "https://news.test/feed");
    const [folder] = await db.insert(folders).values({ userId: ADA, name: "Moved here" }).returning();
    site.during = () => actions.moveFeedToFolderAction(feed.id, folder.id);
    await syncFeed(feed.id, ADA);
    expect((await db.select().from(articles).where(eq(articles.feedId, feed.id))).map((a) => a.folderId)).toEqual([folder.id]);
  });

  it("doesn't put what it learned of the old address on a new one", async () => {
    const feed = await follow(ADA, "https://news.test/old");
    site.during = () => db.update(feeds).set({ url: "https://news.test/new", etag: null, lastModified: null }).where(eq(feeds.id, feed.id));
    await syncFeed(feed.id, ADA);
    expect((await feedNow(feed.id)).etag).toBeNull();
  });
});

describe("a feed changed on two devices at once", () => {
  it("is in the same folder as its articles", async () => {
    const two = await db.insert(folders).values(["One", "Two"].map((name) => ({ userId: ADA, name }))).returning();
    const feed = await follow(ADA, "https://news.test/feed");
    site.items = 200;
    await syncFeed(feed.id, ADA);
    for (let round = 0; round < 25; round++) {
      await Promise.all(two.map((f) => actions.moveFeedToFolderAction(feed.id, f.id)));
      const where = new Set((await db.select().from(articles).where(eq(articles.feedId, feed.id))).map((a) => a.folderId));
      expect([...where], `round ${round}`).toEqual([(await feedNow(feed.id)).folderId]);
    }
  });

  it("leaves the words of an article that is being saved while it's unfollowed", async () => {
    const feed = await follow(ADA, "https://news.test/feed");
    await syncFeed(feed.id, ADA);
    const [article] = await db.select().from(articles).where(eq(articles.feedId, feed.id));
    // The phone has saved it, and is a moment from being done.
    let done = () => {};
    const phone = db.transaction(async (tx) => {
      await tx.insert(directoryItems).values({ userId: ADA, kind: "saved_article", title: article.title, articleId: article.id });
      await new Promise<void>((go) => (done = go));
    });
    await vi.waitUntil(() => done.toString() !== "() => {}");
    await new Promise((go) => setTimeout(go, 50));
    const computer = unfollow(ADA, feed.id);
    await new Promise((go) => setTimeout(go, 100));
    done();
    await Promise.all([phone, computer]);
    const [saved] = await db.select().from(directoryItems).where(eq(directoryItems.userId, ADA));
    expect(saved.content).toContain("Tides come and go");
  });
});

describe("the day's stories", () => {
  it("are there while they are worked out again", async () => {
    const feed = await follow(ADA, "https://news.test/feed");
    site.items = 40;
    await syncFeed(feed.id, ADA);
    await computeTrendingForUser(ADA);
    const stories = () => db.$count(storyClusters, eq(storyClusters.userId, ADA));
    const all = await stories();
    expect(all).toBeGreaterThan(0);
    let working = true;
    const seen = new Set<number>();
    const readers = [1, 2, 3].map(async () => {
      while (working) seen.add(await stories());
    });
    for (let round = 0; round < 20; round++) await computeTrendingForUser(ADA);
    working = false;
    await Promise.all(readers);
    expect([...seen]).toEqual([all]);
  });
});

describe("many people's feeds", () => {
  it("ask a site for one thing at a time, whoever wants it", async () => {
    for (const id of PEOPLE) for (const n of [1, 2, 3]) await follow(id, `https://news.test/${n}`);
    await Promise.all(PEOPLE.map((id) => syncUserFeeds(id)));
    expect(site.most).toBe(1);
    expect(await db.select().from(articles).where(inArray(articles.userId, PEOPLE))).toHaveLength(18);
  });

  it("are read while everyone else gets on", async () => {
    Object.assign(site, { items: 100, slow: 150 });
    for (const id of PEOPLE) await db.insert(feeds).values(Array.from({ length: 30 }, (_, n) => ({ userId: id, url: `https://${id.slice(0, 8)}-${n}.test/feed`, title: `Feed ${n}` })));
    let reading = true;
    const waits: number[] = [];
    const bob = (async () => {
      while (reading) {
        const start = performance.now();
        await db.select({ id: profiles.id }).from(profiles).where(eq(profiles.id, BOB));
        waits.push(performance.now() - start);
        await new Promise((done) => setTimeout(done, 10));
      }
    })();
    const start = performance.now();
    await Promise.all(PEOPLE.map((id) => syncUserFeeds(id)));
    reading = false;
    await bob;
    waits.sort((a, b) => a - b);
    console.log(`feeds: ${Math.round(performance.now() - start)} ms, ${site.mostAtOnce} sites at once; others waited p50 ${Math.round(waits[Math.floor(waits.length / 2)])}, p95 ${Math.round(waits[Math.floor(waits.length * 0.95)])}, most ${Math.round(waits.at(-1)!)} ms`);
    expect((await db.select({ n: sql<number>`count(*)::int` }).from(articles).where(inArray(articles.userId, PEOPLE)))[0].n).toBe(18_000);
    expect(waits.at(-1)!).toBeLessThan(500);
    expect(site.mostAtOnce).toBeLessThanOrEqual(24);
  }, 60_000);
});

describe("briefs", () => {
  it("finished on two devices at once are both remembered", async () => {
    const stories = ["Harbour bridge closes for a year", "Parliament votes on school meals", "Volcano wakes under northern glacier", "Two banks agree to merge", "Marathon record falls in Berlin"];
    const brief = (title: string) => saveUserBrief(ADA, { fingerprint: title, promptHash: "p", content: "It happened [1].", sourceMap: [{ n: 1, id: randomUUID(), title }], usage: null } as Parameters<typeof saveUserBrief>[1]);
    await brief(stories[0]);
    expect(await loadStoryMemory(ADA)).toHaveLength(1);
    await Promise.all(stories.slice(1).map(brief));
    expect((await loadStoryMemory(ADA)).map((s) => s.title).sort()).toEqual([...stories].sort());
  });
});
