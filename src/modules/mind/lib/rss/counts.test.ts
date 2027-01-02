import { expect, it, vi } from "vitest";

const counts: ((rows: { feed_id: string; folder_id: null; count: number }[]) => void)[] = [];
vi.mock("@/lib/db", () => ({ db: { execute: () => new Promise((done) => counts.push(done)) } }));
vi.mock("@/modules/mind/lib/embeddings/backfill", () => ({ expireStaleArticleEmbeddings: vi.fn() }));
const { bustUnreadCounts, getUnreadCountsCached } = await import("./sync");

it("doesn't keep a count that was under way while something was read", async () => {
  const onePage = getUnreadCountsCached("ada");
  bustUnreadCounts("ada");
  counts[0]([{ feed_id: "news", folder_id: null, count: 5 }]);
  await onePage;
  const next = getUnreadCountsCached("ada");
  expect(counts).toHaveLength(2);
  counts[1]([{ feed_id: "news", folder_id: null, count: 4 }]);
  expect((await next).perFeed.news).toBe(4);
});
