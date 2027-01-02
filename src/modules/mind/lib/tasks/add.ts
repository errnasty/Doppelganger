import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { holdOn } from "@/lib/db/hold";
import { directoryItems } from "@/modules/mind/db/schema";
import { editItem, editWithin } from "@/modules/mind/lib/directory/edit";
import { withLine } from "./line";

/** Where a task goes when no note is named. */
const TASKS_NOTE = "Tasks";
type Added = { ok: true; itemId: string } | { ok: false; error: string };

/** Only a note of theirs takes added text, and it is added to what the note says by then. */
const adding = (next: (content: string) => string) => (now: { kind: string; text: string }) =>
  now.kind === "user_note" ? { content: next(now.text) } : null;

async function change(userId: string, itemId: string, next: (content: string) => string): Promise<Added> {
  const r = await editItem(userId, itemId, adding(next));
  return r.ok ? { ok: true, itemId } : { ok: false, error: r.error };
}

/** Adds text to the end of one of their notes. */
export const addToNote = (userId: string, itemId: string, text: string) =>
  change(userId, itemId, (content) => (content.trim() ? `${content.trimEnd()}\n\n${text}` : text));

/** Adds a to-do to a note, or to their Tasks note, which is made the first time. */
export async function addTask(userId: string, task: { text: string; due: string | null; itemId?: string }): Promise<Added> {
  const add = (content: string) => withLine(content, task);
  if (task.itemId) return change(userId, task.itemId, add);
  const { itemId, done } = await db.transaction(async (tx) => {
    // Held, so the first two tasks don't each make a note.
    await holdOn(tx, `tasks-note:${userId}`);
    const [tasks] = await tx
      .select({ id: directoryItems.id })
      .from(directoryItems)
      .where(and(eq(directoryItems.userId, userId), eq(directoryItems.kind, "user_note"), sql`lower(${directoryItems.title}) = ${TASKS_NOTE.toLowerCase()}`))
      .orderBy(asc(directoryItems.createdAt))
      .limit(1);
    const note = tasks ?? (await tx.insert(directoryItems).values({ userId, kind: "user_note", title: TASKS_NOTE, content: "" }).returning({ id: directoryItems.id }))[0];
    return { itemId: note.id, done: await editWithin(tx, userId, note.id, adding(add)) };
  });
  if (!done.ok) return { ok: false, error: done.error };
  done.after();
  return { ok: true, itemId };
}
