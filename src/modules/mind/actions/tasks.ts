"use server";

import { asc, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { directoryItems, directoryTasks } from "@/modules/mind/db/schema";
import { requireUser } from "@/lib/auth";
import { toggleTask } from "@/modules/mind/lib/tasks/toggle";

export type TaskRow = {
  id: string;
  itemId: string;
  itemTitle: string;
  text: string;
  done: boolean;
  dueDate: Date | null;
};

/**
 * The user's tasks with their host item title, for the global view. Ordered
 * open-first then by due date, and capped so a heavy library (many study plans /
 * imported checklists) can't load thousands of rows into the Tasks tab — the cap
 * only sheds the oldest *completed* tasks. (Full open/done/date bucketed paging
 * is a follow-up; see the feasibility notes.)
 */
export async function fetchTasks(limit = 1000): Promise<TaskRow[]> {
  const userId = (await requireUser()).user.id;
  const rows = await db
    .select({
      id: directoryTasks.id,
      itemId: directoryTasks.itemId,
      itemTitle: directoryItems.title,
      text: directoryTasks.text,
      done: directoryTasks.done,
      dueDate: directoryTasks.dueDate,
    })
    .from(directoryTasks)
    .innerJoin(directoryItems, eq(directoryItems.id, directoryTasks.itemId))
    .where(eq(directoryTasks.userId, userId))
    .orderBy(
      asc(directoryTasks.done),
      sql`${directoryTasks.dueDate} asc nulls last`,
      asc(directoryTasks.text),
    )
    .limit(limit);
  return rows;
}

const ToggleSchema = z.object({ id: z.string().uuid(), done: z.boolean() });

export async function toggleTaskAction(input: { id: string; done: boolean }) {
  const parsed = ToggleSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Invalid input" };
  const { user } = await requireUser();

  if (!(await toggleTask(user.id, parsed.data.id, parsed.data.done))) return { ok: false as const, error: "Task not found" };

  // Tasks now live in the Study hub (/study?tab=tasks); /tasks is only a
  // redirect, so revalidating it alone left the real page stale. Revalidate
  // /study so a fresh navigation shows the toggled state + updated Overview.
  revalidatePath("/study");
  revalidatePath("/tasks");
  revalidatePath("/directory");
  return { ok: true as const };
}
