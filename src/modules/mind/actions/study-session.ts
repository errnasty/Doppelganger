import { and, asc, desc, eq, isNotNull, lte } from "drizzle-orm";
import { db } from "@/lib/db";
import { directoryItems, directoryTasks, quizzes } from "@/modules/mind/db/schema";
import { fetchCardStats, fetchDueCards, type DueCard } from "@/modules/mind/actions/review";
import type { TaskRow } from "@/modules/mind/actions/tasks";
import type { QuizForTaking } from "@/modules/mind/actions/quiz";

// A single session should feel finishable — cap the cards so "press start"
// isn't a 200-card marathon. (More come due tomorrow; that's the point.)
const SESSION_CARD_CAP = 20;

export type SessionPlan = {
  /** Due flashcards for this session (capped). */
  cards: DueCard[];
  /** Total due right now (may exceed cards.length — shown for context). */
  dueCount: number;
  /** Tasks due today or overdue. */
  overdueTasks: TaskRow[];
  /** One quiz to include — the most recent. */
  quiz: QuizForTaking | null;
};

/**
 * Assemble "today's session": the due cards, anything overdue, and one quiz —
 * so the Study hub can offer a single "press start" instead of making the user
 * decide what to work on. Server-only (called from the Study page); the plan is
 * handed to the client as props.
 */
export async function composeTodaySession(userId: string): Promise<SessionPlan> {
  const now = new Date();

  const [cards, stats, overdueTasks, quizList] = await Promise.all([
    fetchDueCards(userId, SESSION_CARD_CAP),
    fetchCardStats(userId),
    db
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
      .where(
        and(
          eq(directoryTasks.userId, userId),
          eq(directoryTasks.done, false),
          isNotNull(directoryTasks.dueDate),
          lte(directoryTasks.dueDate, now),
        ),
      )
      .orderBy(asc(directoryTasks.dueDate))
      .limit(10),
    // The most recent quiz, id only: the full row is read below if there is one.
    db
      .select({ id: quizzes.id })
      .from(quizzes)
      .where(eq(quizzes.userId, userId))
      .orderBy(desc(quizzes.createdAt))
      .limit(1),
  ]);

  const chosenQuizId = quizList[0]?.id ?? null;
  let quiz: QuizForTaking | null = null;
  if (chosenQuizId) {
    const [row] = await db
      .select({ id: quizzes.id, title: quizzes.title, questions: quizzes.questions, itemIds: quizzes.itemIds })
      .from(quizzes)
      .where(and(eq(quizzes.id, chosenQuizId), eq(quizzes.userId, userId)))
      .limit(1);
    if (row) quiz = row;
  }

  return { cards, dueCount: stats.due, overdueTasks, quiz };
}
