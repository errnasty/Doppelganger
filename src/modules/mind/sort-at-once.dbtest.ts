import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import type { Tx } from "@/lib/db/hold";
import { profiles } from "@/lib/db/schema";
import { askThreads, directoryFolders, directoryItems } from "@/modules/mind/db/schema";

// Someone using their library and conversations while the app works on them: see docs/many-people.md.

const ADA = randomUUID();
const model = vi.hoisted(() => ({ meanwhile: null as null | (() => Promise<unknown>) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));
vi.mock("@/lib/auth", () => ({ requireUser: async () => ({ user: { id: ADA, email: `${ADA}@at-once.test` } }) }));
vi.mock("@/modules/mind/lib/ai/organize", () => ({
  planLibraryFolders: async () => [{ name: "Science", description: "Science" }],
  assignToFolders: async (items: { id: string }[]) => {
    await model.meanwhile?.();
    return items.map(({ id }) => ({ itemId: id, folderName: "Science" }));
  },
}));

const { runOrganize, undoOrganize } = await import("@/modules/mind/lib/directory/organize");
const { appendMessage } = await import("@/modules/mind/actions/ask-threads");

const pause = (ms: number) => new Promise((go) => setTimeout(go, ms));
/** What another device does, done but for the last moment. `finish` ends it. */
const almost = async (work: (tx: Tx) => Promise<unknown>) => {
  let end = () => {};
  const over = new Promise<void>((go) => (end = go));
  let under = () => {};
  const begun = new Promise<void>((go) => (under = go));
  const all = db.transaction(async (tx) => {
    await work(tx);
    under();
    await over;
  });
  await begun;
  return { finish: () => (end(), all) };
};
const folder = async (name: string) => (await db.insert(directoryFolders).values({ userId: ADA, name }).returning())[0].id;
const item = async (title: string, folderId: string | null = null) => (await db.insert(directoryItems).values({ userId: ADA, kind: "user_note", title, content: "", folderId }).returning())[0].id;
const folderOf = async (id: string) => (await db.select().from(directoryItems).where(eq(directoryItems.id, id)))[0].folderId;

beforeAll(async () => void (await db.insert(profiles).values({ id: ADA, email: `${ADA}@at-once.test` })));
beforeEach(async () => {
  model.meanwhile = null;
  for (const table of [directoryItems, directoryFolders, askThreads]) await db.delete(table).where(eq(table.userId, ADA));
});
afterAll(async () => void (await db.delete(profiles).where(eq(profiles.id, ADA))));

describe("sorting a library", () => {
  it("leaves what was filed by hand meanwhile where it was put", async () => {
    const [mine, tides, other] = [await folder("Mine"), await item("Tides"), await item("Moons")];
    model.meanwhile = () => db.update(directoryItems).set({ folderId: mine }).where(eq(directoryItems.id, tides));
    const done = await runOrganize(ADA, { scope: "unsorted", pruneEmpty: false }, () => {});
    expect(await folderOf(tides)).toBe(mine);
    expect(done.undo.moves.map((m) => m.itemId)).toEqual([other]);
  });

  it("keeps a folder something is being put into", async () => {
    const mine = await folder("Mine");
    await item("Moons");
    let phone: Awaited<ReturnType<typeof almost>> | undefined;
    const sort = runOrganize(ADA, { scope: "everything", pruneEmpty: true }, async ({ phase }) => {
      if (phase === "tidying") phone = await almost((tx) => tx.insert(directoryItems).values({ userId: ADA, kind: "user_note", title: "Tides", content: "", folderId: mine }));
    });
    await vi.waitUntil(() => phone);
    await pause(150);
    await phone!.finish();
    await sort;
    const [tides] = await db.select().from(directoryItems).where(eq(directoryItems.title, "Tides"));
    expect(tides.folderId).toBe(mine);
  });

  it("takes itself back without a folder something is being put into", async () => {
    await item("Moons");
    const { undo } = await runOrganize(ADA, { scope: "unsorted", pruneEmpty: false }, () => {});
    const [science] = undo.createdFolderIds;
    const phone = await almost((tx) => tx.insert(directoryItems).values({ userId: ADA, kind: "user_note", title: "Tides", content: "", folderId: science }));
    const back = db.transaction((tx) => undoOrganize(ADA, undo, tx));
    await pause(150);
    await phone.finish();
    await back;
    const [tides] = await db.select().from(directoryItems).where(eq(directoryItems.title, "Tides"));
    expect(tides.folderId).toBe(science);
  });
});

it("a conversation keeps the name it's given while its first question is saved", async () => {
  const [thread] = await db.insert(askThreads).values({ userId: ADA }).returning();
  const phone = await almost((tx) => tx.update(askThreads).set({ title: "Trip to Kyoto" }).where(eq(askThreads.id, thread.id)));
  const saving = appendMessage({ id: randomUUID(), threadId: thread.id, role: "user", content: "Where should I stay?" });
  await pause(100);
  await phone.finish();
  expect(await saving).toEqual({ ok: true });
  expect((await db.select().from(askThreads).where(eq(askThreads.id, thread.id)))[0].title).toBe("Trip to Kyoto");
});
