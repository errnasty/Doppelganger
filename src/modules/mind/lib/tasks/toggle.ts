import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { directoryItems, directoryTasks, documents } from "@/modules/mind/db/schema";
import { toggleTaskInContent } from "./parse";
import { syncDirectoryTasks } from "./sync";

/**
 * Ticks or unticks a task, false when there is no such task. The note's own
 * text is what counts, so its `[ ]` changes and the tasks are read from it
 * again. If that line is no longer there, only the task itself changes.
 */
export async function toggleTask(userId: string, id: string, done: boolean): Promise<boolean> {
  return db.transaction(async (tx) => {
    const mine = and(eq(directoryTasks.id, id), eq(directoryTasks.userId, userId));
    const [found] = await tx.select({ itemId: directoryTasks.itemId }).from(directoryTasks).where(mine).limit(1);
    if (!found) return false;

    // The note is locked before anything in it is read: two tasks ticked at
    // once would otherwise each write the note as it was before the other.
    const itsItem = and(eq(directoryItems.id, found.itemId), eq(directoryItems.userId, userId));
    const [item] = await tx
      .select({ kind: directoryItems.kind, content: directoryItems.content, documentId: directoryItems.documentId })
      .from(directoryItems)
      .where(itsItem)
      .for("update");
    const [task] = await tx
      .select({ lineIndex: directoryTasks.lineIndex, rawLine: directoryTasks.rawLine })
      .from(directoryTasks)
      .where(mine)
      .limit(1);
    if (!item || !task) return false;

    // A document is shown from its full text; its item holds only the start.
    const itsDocument =
      item.kind === "uploaded_document" && item.documentId
        ? and(eq(documents.id, item.documentId), eq(documents.userId, userId))
        : null;
    const source = itsDocument
      ? (await tx.select({ text: documents.fullText }).from(documents).where(itsDocument).for("update"))[0]?.text
      : item.content;
    const content = source == null ? null : toggleTaskInContent(source, task.lineIndex, task.rawLine, done);

    if (content == null) {
      await tx.update(directoryTasks).set({ done, updatedAt: new Date() }).where(mine);
      return true;
    }
    // Not embedded again: a tick doesn't change what the text is about.
    if (itsDocument) await tx.update(documents).set({ fullText: content }).where(itsDocument);
    await tx
      .update(directoryItems)
      .set({ content: itsDocument ? content.slice(0, 10_000) : content, updatedAt: new Date() })
      .where(itsItem);
    await syncDirectoryTasks(userId, found.itemId, content, tx);
    return true;
  });
}
