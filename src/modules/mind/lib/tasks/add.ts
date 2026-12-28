import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { createNoteAction, updateNoteAction } from "@/modules/mind/actions/directory";
import { directoryItems } from "@/modules/mind/db/schema";
import { withLine } from "./line";

/** Where a task goes when no note is named. */
const TASKS_NOTE = "Tasks";
type Added = { ok: true; itemId: string } | { ok: false; error: string };

async function change(userId: string, itemId: string, next: (content: string) => string): Promise<Added> {
  const [note] = await db
    .select({ content: directoryItems.content })
    .from(directoryItems)
    .where(and(eq(directoryItems.id, itemId), eq(directoryItems.userId, userId), eq(directoryItems.kind, "user_note")))
    .limit(1);
  if (!note) return { ok: false, error: "That note isn't in your library any more." };
  const r = await updateNoteAction({ id: itemId, content: next(note.content ?? "") });
  return r.ok ? { ok: true, itemId } : r;
}

/** Adds text to the end of one of their notes. */
export const addToNote = (userId: string, itemId: string, text: string) =>
  change(userId, itemId, (content) => (content.trim() ? `${content.trimEnd()}\n\n${text}` : text));

/** Adds a to-do to a note, or to their Tasks note, which is made the first time. */
export async function addTask(userId: string, task: { text: string; due: string | null; itemId?: string }): Promise<Added> {
  const add = (content: string) => withLine(content, task);
  if (task.itemId) return change(userId, task.itemId, add);
  const [tasks] = await db
    .select({ id: directoryItems.id })
    .from(directoryItems)
    .where(and(eq(directoryItems.userId, userId), eq(directoryItems.kind, "user_note"), sql`lower(${directoryItems.title}) = ${TASKS_NOTE.toLowerCase()}`))
    .orderBy(asc(directoryItems.createdAt))
    .limit(1);
  if (tasks) return change(userId, tasks.id, add);
  return createNoteAction({ title: TASKS_NOTE, content: add("") });
}
