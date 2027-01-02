import "server-only";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { dayIn } from "@/lib/days";
import { articles, books, dailyBriefs, directoryItems, directoryTasks, readingSessions } from "@/modules/mind/db/schema";
import { briefStories, type BriefStory } from "@/modules/mind/lib/today/brief-glance";

// What Mind has for the cards on Home. Everything is read from what's stored:
// opening Home never asks an AI for anything.

export type HomeBrief = { stories: BriefStory[]; day: string; time: string };

/** The latest brief in short, and when it was written. Null before the first one. */
export async function getBriefForHome(userId: string, timezone: string): Promise<HomeBrief | null> {
  const [row] = await db
    .select({ content: dailyBriefs.content, at: dailyBriefs.generatedAt })
    .from(dailyBriefs)
    .where(eq(dailyBriefs.userId, userId));
  const stories = row ? briefStories(row.content) : [];
  if (!stories.length) return null;
  return {
    stories,
    day: dayIn(timezone, row.at),
    time: row.at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: timezone }),
  };
}

export type LastRead = { id: string; title: string; day: string; href: string };

/** What was read last, the newest first, without what's finished or no longer kept. */
export async function getLastRead(userId: string, most = 3): Promise<LastRead[]> {
  const rows = await db
    .select({ kind: readingSessions.itemKind, id: readingSessions.itemId, day: readingSessions.day })
    .from(readingSessions)
    .where(eq(readingSessions.userId, userId))
    .orderBy(desc(readingSessions.updatedAt))
    .limit(40);
  const recent = [...new Map(rows.toReversed().map((r) => [r.id, r])).values()].sort((a, b) => rows.indexOf(a) - rows.indexOf(b));
  const ids = (kind: (typeof rows)[number]["kind"]) => recent.filter((r) => r.kind === kind).map((r) => r.id);
  const [fromFeeds, kept, fromBooks] = await Promise.all([
    ids("article").length
      ? db
          .select({ id: articles.id, title: articles.title })
          .from(articles)
          .where(and(eq(articles.userId, userId), inArray(articles.id, ids("article"))))
      : [],
    ids("directory_item").length
      ? db
          .select({ id: directoryItems.id, title: directoryItems.title })
          .from(directoryItems)
          .where(and(eq(directoryItems.userId, userId), inArray(directoryItems.id, ids("directory_item")), ne(directoryItems.readingStatus, "done")))
      : [],
    ids("book").length
      ? db
          .select({ id: books.id, title: books.title })
          .from(books)
          .where(and(eq(books.userId, userId), inArray(books.id, ids("book")), eq(books.status, "reading")))
      : [],
  ]);
  const titles = new Map([...fromFeeds, ...kept, ...fromBooks].map((r) => [r.id, r.title]));
  return recent
    .flatMap(({ kind, id, day }) => {
      const title = titles.get(id);
      return title ? [{ id, title, day, href: kind === "article" ? `/feeds?article=${id}` : kind === "book" ? `/books/${id}` : `/directory?item=${id}` }] : [];
    })
    .slice(0, most);
}

export type HomeTask = { id: string; text: string; from: string; href: string; due: string | null };

/** Open tasks from notes, the soonest first, and how many there are in all. */
export async function getOpenTasks(userId: string, most = 4): Promise<{ tasks: HomeTask[]; total: number }> {
  const rows = await db
    .select({
      id: directoryTasks.id,
      text: directoryTasks.text,
      due: directoryTasks.dueDate,
      itemId: directoryItems.id,
      from: directoryItems.title,
      total: sql<number>`count(*) over ()::int`,
    })
    .from(directoryTasks)
    .innerJoin(directoryItems, eq(directoryItems.id, directoryTasks.itemId))
    .where(and(eq(directoryTasks.userId, userId), eq(directoryTasks.done, false)))
    .orderBy(sql`${directoryTasks.dueDate} asc nulls last`, asc(directoryTasks.text))
    .limit(most);
  return {
    // Due dates are kept as midnight UTC.
    tasks: rows.map(({ itemId, due, total: _, ...r }) => ({ ...r, href: `/directory?item=${itemId}`, due: due && due.toISOString().slice(0, 10) })),
    total: rows[0]?.total ?? 0,
  };
}
