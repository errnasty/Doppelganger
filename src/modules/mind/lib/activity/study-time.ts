import "server-only";
import { and, eq, gte, inArray, isNotNull, lte, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { addDays, dayIn } from "@/lib/days";
import {
  directoryItems,
  flashcardReviews,
  itemTags,
  quizAttempts,
  quizzes,
  readingSessions,
  tags,
} from "@/modules/mind/db/schema";

/** Time spent on one item (or one quiz) in a day, with every tag that applies. */
export type StudyTime = { day: string; seconds: number; tagIds: string[] };

export const listTags = (userId: string): Promise<{ id: string; name: string }[]> =>
  db.select({ id: tags.id, name: tags.name }).from(tags).where(eq(tags.userId, userId)).orderBy(tags.name);

/**
 * Reading, flashcard and quiz time between two days, for counting skill hours.
 * A saved article and its Directory item share their tags, whichever was opened.
 */
export async function getStudyTime(
  userId: string,
  { from, to, timezone }: { from: string; to: string; timezone: string },
): Promise<StudyTime[]> {
  // Wide enough for any timezone; the exact day is decided below.
  const since = new Date(`${addDays(from, -1)}T00:00:00Z`);
  const until = new Date(`${addDays(to, 2)}T00:00:00Z`);
  const [reading, reviews, attempts] = await Promise.all([
    db
      .select({
        day: readingSessions.day,
        seconds: readingSessions.activeSeconds,
        kind: readingSessions.itemKind,
        itemId: readingSessions.itemId,
      })
      .from(readingSessions)
      .where(and(eq(readingSessions.userId, userId), gte(readingSessions.day, from), lte(readingSessions.day, to))),
    db
      .select({ at: flashcardReviews.reviewedAt, seconds: flashcardReviews.durationSeconds, itemId: flashcardReviews.itemId })
      .from(flashcardReviews)
      .where(
        and(
          eq(flashcardReviews.userId, userId),
          gte(flashcardReviews.reviewedAt, since),
          lte(flashcardReviews.reviewedAt, until),
          isNotNull(flashcardReviews.itemId),
        ),
      ),
    db
      .select({ at: quizAttempts.completedAt, seconds: quizAttempts.durationSeconds, itemIds: quizzes.itemIds })
      .from(quizAttempts)
      .innerJoin(quizzes, eq(quizzes.id, quizAttempts.quizId))
      .where(
        and(
          eq(quizAttempts.userId, userId),
          gte(quizAttempts.completedAt, since),
          lte(quizAttempts.completedAt, until),
        ),
      ),
  ]);

  type Entry = { day: string; seconds: number; refs: string[] };
  const item = (id: string) => `directory_item:${id}`;
  const entries: Entry[] = [
    ...reading.map((r) => ({ day: r.day, seconds: r.seconds, refs: [`${r.kind}:${r.itemId}`] })),
    ...reviews.map((r) => ({ day: dayIn(timezone, r.at), seconds: r.seconds ?? 0, refs: [item(r.itemId!)] })),
    ...attempts.map((a) => ({ day: dayIn(timezone, a.at), seconds: a.seconds ?? 0, refs: a.itemIds.map(item) })),
  ].filter((e) => e.seconds > 0 && e.day >= from && e.day <= to);
  if (!entries.length) return [];

  const idsOf = (kind: string) =>
    [...new Set(entries.flatMap((e) => e.refs))].filter((r) => r.startsWith(`${kind}:`)).map((r) => r.slice(kind.length + 1));
  const [articleIds, itemIds] = [idsOf("article"), idsOf("directory_item")];
  const linked = await db
    .select({ id: directoryItems.id, articleId: directoryItems.articleId, documentId: directoryItems.documentId })
    .from(directoryItems)
    .where(
      and(
        eq(directoryItems.userId, userId),
        or(inArray(directoryItems.id, itemIds), inArray(directoryItems.articleId, articleIds)),
      ),
    );
  // Everything whose tags count for a ref, the ref itself included.
  const related = new Map<string, Set<string>>();
  const relate = (ref: string, other: string) => {
    if (!related.has(ref)) related.set(ref, new Set([ref]));
    related.get(ref)!.add(other);
  };
  for (const l of linked) {
    if (l.articleId) {
      relate(item(l.id), `article:${l.articleId}`);
      relate(`article:${l.articleId}`, item(l.id));
    }
    if (l.documentId) relate(item(l.id), `document:${l.documentId}`);
  }

  const wanted = [
    ...new Set([...articleIds, ...itemIds, ...linked.flatMap((l) => [l.id, l.articleId, l.documentId])]),
  ].filter((id): id is string => Boolean(id));
  const tagged = new Map<string, string[]>();
  for (const t of await db
    .select({ tagId: itemTags.tagId, kind: itemTags.itemKind, itemId: itemTags.itemId })
    .from(itemTags)
    .where(and(eq(itemTags.userId, userId), inArray(itemTags.itemId, wanted)))) {
    const ref = `${t.kind}:${t.itemId}`;
    tagged.set(ref, [...(tagged.get(ref) ?? []), t.tagId]);
  }
  return entries.map(({ day, seconds, refs }) => ({
    day,
    seconds,
    tagIds: [
      ...new Set(refs.flatMap((r) => [...(related.get(r) ?? [r])]).flatMap((r) => tagged.get(r) ?? [])),
    ],
  }));
}
