import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { addDays } from "@/lib/days";
import {
  books,
  articles,
  dailyBriefs,
  directoryFlashcards,
  directoryFolders,
  directoryItems,
  directoryTasks,
  feeds,
  flashcardReviews,
  itemTags,
  readingSessions,
  tags,
} from "@/modules/mind/db/schema";
import { briefSettingsKey, DEFAULT_BRIEF_LEVEL } from "@/modules/mind/lib/today/brief-plan";
import { briefSettingsHash } from "@/modules/mind/lib/today/brief-queue";
import { parseTasks } from "@/modules/mind/lib/tasks/parse";
import { ARTICLES, BOOKS, BRIEF, FOLDERS, NOTES, QUESTIONS, SITES, TAGS, WORDS } from "./sample-content";

/** How long the sample person has been learning Spanish. */
const STUDY_DAYS = 120;
const DUE_TODAY = 8;

/** Fills a sample account's library. Answers with the tag its Spanish is under, and the minutes spent on it. */
export async function seedSample(userId: string, today: string): Promise<{ tagId: string; minutes: Map<string, number> }> {
  // Late enough to be past in most places, and early enough to be the same day.
  const at = (ago: number, minute = 0) => new Date(Date.now() - ago * 86_400_000 - (20 + minute) * 60_000);

  const sites = SITES.map((s) => ({ id: randomUUID(), userId, ...s, siteUrl: new URL(s.url).origin, lastFetchedAt: at(0) }));
  const stories = ARTICLES.map((a, i) => ({
    id: randomUUID(),
    userId,
    feedId: sites[a.site].id,
    guid: `sample-${i}`,
    url: `${sites[a.site].siteUrl}/${i + 1}`,
    title: a.title,
    author: null,
    excerpt: a.text[0],
    fullText: a.text.map((p) => `<p>${p}</p>`).join(""),
    fullTextFetchedAt: at(a.ago),
    publishDate: at(a.ago, i * 37),
    readStatus: a.read ? ("read" as const) : ("unread" as const),
    starred: Boolean(a.starred),
    readLater: Boolean(a.later),
    wordCount: a.text.join(" ").split(" ").length,
    trendScore: (ARTICLES.length - i) / ARTICLES.length,
  }));
  const folders = FOLDERS.map((name, position) => ({ id: randomUUID(), userId, name, position }));
  const labels = TAGS.map((name) => ({ id: randomUUID(), userId, name, slug: name.toLowerCase() }));
  const notes = NOTES.map((n, i) => ({
    id: randomUUID(),
    userId,
    folderId: folders[n.folder].id,
    kind: "user_note" as const,
    title: n.title,
    content: n.text,
    readingStatus: n.status,
    updatedAt: at(i * 3),
  }));

  // Older words are known better: they come back less often and last longer.
  const cards = [
    ...WORDS.map(([spanish, english]) => ({ note: 0, question: spanish, answer: english })),
    ...QUESTIONS,
  ].map((c, i, all) => {
    const age = 1 - i / all.length;
    const due = i >= all.length - DUE_TODAY;
    const stability = due ? 4 : 6 + Math.round(age * 74);
    const last = due ? 4 : 1 + (i % Math.max(2, Math.round(stability / 2)));
    return {
      id: randomUUID(),
      userId,
      itemId: notes[c.note].id,
      question: c.question,
      answer: c.answer,
      stability,
      difficulty: 5,
      repetitions: due ? 2 : 3 + Math.round(age * 6),
      intervalDays: stability,
      lastReviewedAt: at(last, i % 40),
      dueDate: due ? at(0) : new Date(Date.now() + (stability - last) * 86_400_000),
      createdAt: at(Math.min(STUDY_DAYS, Math.round(age * STUDY_DAYS) + 5)),
    };
  });
  const spanish = cards.filter((c) => c.itemId === notes[0].id);

  const minutes = new Map<string, number>();
  const sessions: (typeof readingSessions.$inferInsert)[] = [];
  const reviews: (typeof flashcardReviews.$inferInsert)[] = [];
  for (let ago = 0; ago < STUDY_DAYS; ago++) {
    if (ago % 7 === 4) continue;
    const day = addDays(today, -ago);
    const spent = 16 + ((ago * 7) % 19);
    minutes.set(day, spent);
    sessions.push({ userId, itemKind: "directory_item", itemId: notes[0].id, day, activeSeconds: spent * 60, title: notes[0].title, folderName: FOLDERS[0], updatedAt: at(ago, 30) });
    // Without a card to its name a review counts for the week, and not twice for the skill.
    if (ago > 0 && ago < 60) {
      for (let n = 0; n < 6 + (ago % 5); n++) {
        reviews.push({ userId, cardId: spanish[(ago * 11 + n) % spanish.length].id, rating: n % 7 === 0 ? 2 : 3, durationSeconds: 7 + (n % 5), reviewedAt: at(ago, n) });
      }
    }
  }

  // The last two articles they opened.
  for (const [ago, i] of ARTICLES.flatMap((a, i) => (a.read ? [i] : [])).slice(0, 2).entries()) {
    sessions.push({ userId, itemKind: "article", itemId: stories[i].id, day: addDays(today, -ago), activeSeconds: 200, title: stories[i].title, folderName: null, updatedAt: at(ago) });
  }

  await db.transaction(async (tx) => {
    await tx.insert(feeds).values(sites);
    await tx.insert(articles).values(stories);
    await tx.insert(directoryFolders).values(folders);
    await tx.insert(tags).values(labels);
    await tx.insert(directoryItems).values(notes);
    await tx.insert(directoryTasks).values(
      notes.flatMap((n) => parseTasks(n.content).map(({ dueDate: _, ...t }) => ({ ...t, userId, itemId: n.id }))),
    );
    await tx.insert(itemTags).values(
      NOTES.flatMap((n, i) => {
        const label = labels.find((l) => l.name === n.tag);
        return label ? [{ userId, tagId: label.id, itemKind: "directory_item" as const, itemId: notes[i].id }] : [];
      }),
    );
    await tx.insert(directoryFlashcards).values(cards);
    await tx.insert(readingSessions).values(sessions);
    await tx.insert(flashcardReviews).values(reviews);
    await tx.insert(books).values(BOOKS.map(({ ago, ...b }) => ({ ...b, userId, startedOn: ago === null ? null : addDays(today, -ago - 30), finishedOn: b.status === "finished" && ago !== null ? addDays(today, -ago) : null })));
    await tx.insert(dailyBriefs).values({
      userId,
      // Left empty so that nothing offers to write it again.
      fingerprint: "",
      promptHash: briefSettingsHash(briefSettingsKey(DEFAULT_BRIEF_LEVEL, [])),
      content: BRIEF,
      sourceMap: stories.slice(0, 5).map((a, i) => ({ n: i + 1, id: a.id, title: a.title, url: a.url, feedTitle: SITES[ARTICLES[i].site].title })),
    });
  });
  return { tagId: labels[0].id, minutes };
}
