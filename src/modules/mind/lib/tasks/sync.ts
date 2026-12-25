import { and, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { directoryItems, directoryTasks } from "@/modules/mind/db/schema";
import { parseTasks } from "./parse";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Re-materialize a Directory item's markdown tasks: delete its existing rows,
 * re-insert whatever the current content parses to. Idempotent — call after any
 * save of a note/document. A task whose words stay the same keeps its id, so a
 * page that is already open can still tick or untick it. Kept server-side
 * (touches db); the parser it uses is pure and lives in ./parse.
 */
export async function syncDirectoryTasks(
  userId: string,
  itemId: string,
  content: string | null,
  /** The edit this belongs to, when there is one. */
  within?: Tx,
): Promise<void> {
  const parsed = parseTasks(content);

  const sync = async (tx: Tx) => {
    const mine = and(eq(directoryTasks.userId, userId), eq(directoryTasks.itemId, itemId));
    // Locked, so two saves at once can't both bring the same tasks back.
    await tx.select({ id: directoryItems.id }).from(directoryItems).where(eq(directoryItems.id, itemId)).for("update");
    const before = await tx
      .select({ id: directoryTasks.id, text: directoryTasks.text })
      .from(directoryTasks)
      .where(mine)
      .orderBy(asc(directoryTasks.lineIndex));
    await tx.delete(directoryTasks).where(mine);
    if (parsed.length === 0) return;

    const idFor = (text: string) => {
      const i = before.findIndex((t) => t.text === text);
      return i < 0 ? undefined : before.splice(i, 1)[0].id;
    };
    await tx.insert(directoryTasks).values(
      parsed.map((t) => ({
        id: idFor(t.text),
        userId,
        itemId,
        text: t.text,
        done: t.done,
        // Store the date at UTC midnight; the column is timestamptz.
        dueDate: t.dueDate ? new Date(`${t.dueDate}T00:00:00Z`) : null,
        lineIndex: t.lineIndex,
        rawLine: t.rawLine,
      })),
    );
  };
  await (within ? sync(within) : db.transaction(sync));
}
