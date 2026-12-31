import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import type { AboutSection } from "@/lib/about/areas";
import { addDays, dayIn, fullDay } from "@/lib/days";
import { getTimezone } from "@/lib/profile/timezone";
import { directoryItems, directoryTasks } from "@/modules/mind/db/schema";
import { getDueCards } from "@/modules/mind/lib/activity/due";
import { getKnowledge } from "@/modules/mind/lib/activity/knowledge";
import type { Logged } from "@/modules/mind/lib/activity/logged";
import { getMindWeek } from "@/modules/mind/lib/activity/week";
import { NEWS_POINTS, READING_POINTS } from "@/modules/mind/lib/srs/knowledge";

const WEEKS = 4;
const MOST_TASKS = 15;
const KINDS: Record<string, string> = {
  saved_article: "saved articles",
  uploaded_document: "documents",
  user_note: "notes",
};

/** Reading, flashcards and tasks, as sentences. What the library says is found separately. */
export async function aboutStudy(userId: string, logged?: Logged): Promise<AboutSection[]> {
  const timezone = await getTimezone(userId);
  const today = dayIn(timezone);
  const ends = Array.from({ length: WEEKS }, (_, i) => addDays(today, -7 * i));
  const [knowledge, cards, weeks, tasks, kept] = await Promise.all([
    getKnowledge(userId, { logged }),
    getDueCards(userId),
    Promise.all(ends.map((end) => getMindWeek(userId, end, timezone))),
    db
      .select({ text: directoryTasks.text, due: directoryTasks.dueDate, item: directoryItems.title })
      .from(directoryTasks)
      .innerJoin(directoryItems, eq(directoryItems.id, directoryTasks.itemId))
      .where(and(eq(directoryTasks.userId, userId), eq(directoryTasks.done, false)))
      .orderBy(sql`${directoryTasks.dueDate} asc nulls last`, asc(directoryTasks.text)),
    db
      .select({ kind: directoryItems.kind, n: sql<number>`count(*)::int` })
      .from(directoryItems)
      .where(eq(directoryItems.userId, userId))
      .groupBy(directoryItems.kind),
  ]);
  // Due dates are kept as midnight UTC.
  const due = (d: Date | null) => d && d.toISOString().slice(0, 10);
  return [
    {
      title: "Knowledge and flashcards",
      lines: [
        knowledge.value === null
          ? `Knowledge: not enough reviews for a score yet (${knowledge.progress})`
          : `Knowledge: ${knowledge.value} out of 100, from what the flashcards say is still remembered and, for ${READING_POINTS + NEWS_POINTS} points at most, from hours of reading and days with the news`,
        `Flashcards: ${cards.total} in all, ${cards.due} due now`,
      ],
    },
    {
      title: "Reading and reviews, by week",
      lines: weeks.map((w, i) => {
        const when = i === 0 ? "Last 7 days" : `7 days to ${fullDay(ends[i])}`;
        return `- ${when}: ${w.readingMinutes} minutes read, ${w.cardsReviewed} flashcards reviewed`;
      }),
    },
    {
      title: `Open tasks (${tasks.length})`,
      lines: tasks.slice(0, MOST_TASKS).map((t) => {
        const day = due(t.due);
        return `- ${t.text} (from "${t.item}"${day ? `, due ${fullDay(day)}${day < today ? ", overdue" : ""}` : ""})`;
      }),
    },
    { title: "Library", lines: kept.map((k) => `- ${k.n} ${KINDS[k.kind] ?? k.kind}`) },
  ].filter((s) => s.lines.length);
}
