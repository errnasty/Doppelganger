import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { directoryFolders, directoryItems, feeds, folders } from "@/modules/mind/db/schema";
import { bulkMoveDirectoryItemsAction, moveDirectoryFolderToParentAction } from "@/modules/mind/actions/directory";
import { moveFeedToFolderAction } from "@/modules/mind/actions/feeds";

const [ADA, BOB] = [randomUUID(), randomUUID()];
vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));
vi.mock("@/lib/auth", () => ({ requireUser: async () => ({ user: { id: ADA, email: "ada@folders.test" } }) }));

beforeAll(async () => {
  await db.insert(profiles).values([{ id: ADA }, { id: BOB }]);
});
afterAll(async () => {
  await db.delete(profiles).where(inArray(profiles.id, [ADA, BOB]));
});

it("puts things in someone's own folders, never in another person's", async () => {
  const [mine, theirs] = await db.insert(directoryFolders).values([{ userId: ADA, name: "Mine" }, { userId: BOB, name: "Theirs" }]).returning();
  const [inner] = await db.insert(directoryFolders).values({ userId: ADA, name: "Inner" }).returning();
  const [note] = await db.insert(directoryItems).values({ userId: ADA, kind: "user_note", title: "Tides" }).returning();
  const where = async () => (await db.select().from(directoryItems).where(eq(directoryItems.id, note.id)))[0].folderId;
  const parent = async () => (await db.select().from(directoryFolders).where(eq(directoryFolders.id, inner.id)))[0].parentId;

  await bulkMoveDirectoryItemsAction([note.id], mine.id);
  expect(await where()).toBe(mine.id);
  await bulkMoveDirectoryItemsAction([note.id], theirs.id);
  expect(await where()).toBeNull();
  await moveDirectoryFolderToParentAction(inner.id, mine.id);
  expect(await parent()).toBe(mine.id);
  await moveDirectoryFolderToParentAction(inner.id, theirs.id);
  expect(await parent()).toBeNull();
});

it("does the same for the sites someone follows", async () => {
  const [mine, theirs] = await db.insert(folders).values([{ userId: ADA, name: "Mine" }, { userId: BOB, name: "Theirs" }]).returning();
  const [feed] = await db.insert(feeds).values({ userId: ADA, url: "https://tides.test/feed", title: "Tides" }).returning();
  const where = async () => (await db.select().from(feeds).where(eq(feeds.id, feed.id)))[0].folderId;
  await moveFeedToFolderAction(feed.id, mine.id);
  expect(await where()).toBe(mine.id);
  await moveFeedToFolderAction(feed.id, theirs.id);
  expect(await where()).toBeNull();
});
