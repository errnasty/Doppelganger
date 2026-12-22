import { and, eq, lte, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { directoryTasks } from "@/modules/mind/db/schema";
import { fetchCardStats } from "@/modules/mind/actions/review";

export type TodayGlance = {
  dueCards: number;
  reviewMinutes: number;
  tasksDueToday: number;
};

/** Open tasks whose due date is today or earlier — the "due today" count. */
async function fetchTasksDueToday(userId: string): Promise<number> {
  // End of today (local server time is fine — this is a soft nudge count).
  const now = new Date();
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(directoryTasks)
    .where(
      and(
        eq(directoryTasks.userId, userId),
        eq(directoryTasks.done, false),
        lte(directoryTasks.dueDate, endOfToday),
      ),
    );
  return row?.count ?? 0;
}

/**
 * Everything the Today "at a glance" strip needs, in one parallel batch. Each
 * read is independently fail-soft: one slow/failed query yields a zero for
 * that stat, never a broken page.
 */
export async function fetchTodayGlance(userId: string): Promise<TodayGlance> {
  const [stats, tasks] = await Promise.allSettled([
    fetchCardStats(userId),
    fetchTasksDueToday(userId),
  ]);
  const dueCards = stats.status === "fulfilled" ? stats.value.due : 0;
  const tasksDueToday = tasks.status === "fulfilled" ? tasks.value : 0;
  return {
    dueCards,
    // ~7s/card is a realistic reveal+grade pace; keeps the "about N min" honest.
    reviewMinutes: Math.max(1, Math.round((dueCards * 7) / 60)),
    tasksDueToday,
  };
}
