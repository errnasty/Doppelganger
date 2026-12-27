import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { itemTags, tags } from "@/modules/mind/db/schema";
import { mergeTags } from "./merge";

const [ADA, BOB, KEPT, OLD, OLDER, BOBS] = Array.from({ length: 6 }, () => randomUUID());
const [FIRST, SECOND] = [randomUUID(), randomUUID()];
const links = async () => (await db.select().from(itemTags).where(eq(itemTags.userId, ADA))).map((l) => [l.tagId, l.itemId]).sort();
const tagIds = async () => (await db.select({ id: tags.id }).from(tags).where(inArray(tags.userId, [ADA, BOB]))).map((t) => t.id).sort();
const clear = () => db.delete(profiles).where(inArray(profiles.id, [ADA, BOB]));

beforeEach(async () => {
  await clear();
  await db.insert(profiles).values([{ id: ADA }, { id: BOB }]);
  await db.insert(tags).values(
    [[KEPT, ADA], [OLD, ADA], [OLDER, ADA], [BOBS, BOB]].map(([id, userId], i) => ({ id, userId, name: `Tag ${i}`, slug: `tag-${i}` })),
  );
  // The first item has both old tags, the second one the old and the kept.
  await db.insert(itemTags).values(
    [[OLD, FIRST], [OLDER, FIRST], [OLD, SECOND], [KEPT, SECOND]].map(([tagId, itemId]) => ({ tagId, itemId, itemKind: "directory_item" as const, userId: ADA })),
  );
});
afterAll(clear);

it("puts each item under the kept tag once", async () => {
  expect(await mergeTags(ADA, KEPT, [OLD, OLDER])).toBe(2);
  expect(await links()).toEqual([[KEPT, FIRST], [KEPT, SECOND]].sort());
  expect(await tagIds()).toEqual([KEPT, BOBS].sort());
});

it("never loses a tag to two merges at once", async () => {
  await Promise.all([mergeTags(ADA, KEPT, [OLD]), mergeTags(ADA, OLD, [KEPT])]);
  const left = (await tagIds()).filter((id) => id === KEPT || id === OLD);
  expect(left).toHaveLength(1);
  expect((await links()).filter(([tag]) => tag === left[0])).toHaveLength(2);
});

it("won't move anything to or from someone else's tag", async () => {
  const before = [await links(), await tagIds()];
  expect(await mergeTags(ADA, BOBS, [OLD])).toBeNull();
  expect(await mergeTags(ADA, KEPT, [BOBS])).toBe(0);
  expect([await links(), await tagIds()]).toEqual(before);
});
