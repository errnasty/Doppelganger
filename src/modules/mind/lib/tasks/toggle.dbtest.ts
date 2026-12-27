import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { directoryItems, directoryTasks, documents } from "@/modules/mind/db/schema";
import { syncDirectoryTasks } from "./sync";
import { toggleTask } from "./toggle";

const [ADA, BOB, NOTE, DOC, ITEM] = Array.from({ length: 5 }, () => randomUUID());
const LIST = ["One", "Two", "Three", "Four", "Five"];
const written = (mark: string) => LIST.map((text) => `- [${mark}] ${text}`).join("\n");
const tasksOf = (item: string) => db.select().from(directoryTasks).where(eq(directoryTasks.itemId, item)).orderBy(asc(directoryTasks.lineIndex));

beforeAll(async () => {
  await db.insert(profiles).values([{ id: ADA }, { id: BOB }]);
  await db.insert(documents).values({ id: DOC, userId: ADA, title: "A document", kind: "markdown", sizeBytes: 1, fullText: written(" ") });
  await db.insert(directoryItems).values([
    { id: NOTE, userId: ADA, kind: "user_note", title: "A note", content: written(" ") },
    { id: ITEM, userId: ADA, kind: "uploaded_document", documentId: DOC, title: "A document", content: written(" ") },
  ]);
  for (const item of [NOTE, ITEM]) await syncDirectoryTasks(ADA, item, written(" "));
});
afterAll(async () => {
  await db.delete(profiles).where(eq(profiles.id, ADA));
  await db.delete(profiles).where(eq(profiles.id, BOB));
});

it.each([["note", NOTE], ["document", ITEM]])("keeps every tick when several in one %s are ticked at once", async (_, item) => {
  const before = await tasksOf(item);
  expect(await Promise.all(before.map((task) => toggleTask(ADA, task.id, true)))).toEqual(LIST.map(() => true));
  const [{ content }] = await db.select({ content: directoryItems.content }).from(directoryItems).where(eq(directoryItems.id, item));
  expect(content).toBe(written("x"));
  expect((await tasksOf(item)).map((t) => [t.id, t.done])).toEqual(before.map((t) => [t.id, true]));
});

it("ticks a document's full text", async () => {
  const [doc] = await db.select({ text: documents.fullText }).from(documents).where(eq(documents.id, DOC));
  expect(doc.text).toBe(written("x"));
});

it("leaves someone else's task alone", async () => {
  const [task] = await tasksOf(NOTE);
  expect(await toggleTask(BOB, task.id, false)).toBe(false);
  expect((await tasksOf(NOTE))[0].done).toBe(true);
});
