import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { articles, feeds, folders } from "@/modules/mind/db/schema";
import { syncSomeFeeds } from "@/modules/mind/lib/rss/sync";
import { followAll } from "./follow";
import { parseOpml } from "./import";

vi.mock("node:dns/promises", () => ({ lookup: async () => [{ address: "93.184.215.14", family: 4 }] }));

const ADA = randomUUID();
const theirs = () => db.select().from(feeds).where(eq(feeds.userId, ADA));
const site = (n: number) => `<outline type="rss" text="Site ${n}" xmlUrl="https://site${n}.test/feed" />`;
const range = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => site(from + i)).join("");
const LIST = parseOpml(
  `<opml><body><outline text="News">${range(0, 60)}</outline><outline text="Science">${range(60, 98)}</outline>${range(98, 100)}${site(3)}<outline type="rss" text="Odd" xmlUrl="javascript:alert(1)" /></body></opml>`,
);

beforeAll(async () => {
  await db.insert(profiles).values({ id: ADA });
  await db.insert(folders).values({ userId: ADA, name: "News" });
});
afterEach(() => vi.unstubAllGlobals());
afterAll(async () => {
  await db.delete(profiles).where(eq(profiles.id, ADA));
});

it("follows a hundred sites, in their folders, and nothing twice", async () => {
  const first = await followAll(ADA, LIST);
  expect({ ...first, added: first.added.length }).toEqual({ added: 100, foldersCreated: 1, skipped: 1, unusable: 1 });
  const names = new Map((await db.select().from(folders).where(eq(folders.userId, ADA))).map((f) => [f.id, f.name]));
  const folderOf = new Map((await theirs()).map((f) => [f.title, f.folderId && names.get(f.folderId)]));
  // The one that is there twice keeps its first place, which is outside any folder.
  expect([folderOf.get("Site 0"), folderOf.get("Site 60"), folderOf.get("Site 98"), folderOf.get("Site 3")]).toEqual(["News", "Science", null, null]);
  expect((await followAll(ADA, LIST)).added).toEqual([]);
});

it("reads them many at a time, and a broken one holds up no other", async () => {
  let [now, most] = [0, 0];
  vi.stubGlobal("fetch", async (address: string | URL) => {
    most = Math.max(most, ++now);
    await new Promise((resolve) => setTimeout(resolve, 40));
    now--;
    const n = Number(String(address).match(/site(\d+)/)![1]);
    if (n % 10 === 0) return new Response("Gone", { status: 404 });
    return new Response(`<rss version="2.0"><channel><title>S</title><item><title>Story</title><link>https://site${n}.test/1</link><guid>${n}</guid></item></channel></rss>`);
  });
  const results = await syncSomeFeeds(ADA, (await theirs()).map((f) => f.id));
  expect(results.filter((r) => r.errored)).toHaveLength(10);
  expect(await db.select({ id: articles.id }).from(articles).where(eq(articles.userId, ADA))).toHaveLength(90);
  expect(most).toBeGreaterThan(10);
  expect(most).toBeLessThanOrEqual(24);
  expect((await theirs()).filter((f) => f.lastError)).toHaveLength(10);
});
