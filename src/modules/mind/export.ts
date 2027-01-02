import "server-only";
import { and, eq, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { rowsOf, type ExportParts } from "@/lib/export/rows";
import {
  articles,
  books,
  askMemory,
  askMessages,
  askThreads,
  briefFeedback,
  directoryFlashcards,
  directoryFolders,
  directoryItems,
  directoryLinks,
  directoryTasks,
  documents,
  feeds,
  flashcardReviews,
  folders,
  itemTags,
  quizAttempts,
  quizzes,
  readingSessions,
  tags,
} from "./db/schema";

/** Mind's part of someone's own copy of their data. Of the feeds' articles, only the ones they kept. */
export const exportMind = (userId: string): ExportParts => ({
  folders: rowsOf(directoryFolders, userId),
  items: rowsOf(directoryItems, userId, ["embedding", "contentTsv", "preview"]),
  links: rowsOf(directoryLinks, userId),
  tasks: rowsOf(directoryTasks, userId),
  documents: rowsOf(documents, userId, ["storagePath"]),
  tags: rowsOf(tags, userId),
  itemTags: rowsOf(itemTags, userId),
  flashcards: rowsOf(directoryFlashcards, userId),
  reviews: rowsOf(flashcardReviews, userId),
  quizzes: rowsOf(quizzes, userId),
  quizAttempts: rowsOf(quizAttempts, userId),
  readingSessions: rowsOf(readingSessions, userId),
  books: rowsOf(books, userId),
  feedFolders: rowsOf(folders, userId),
  feeds: rowsOf(feeds, userId, ["etag", "lastModified", "lastError"]),
  keptArticles: () =>
    db
      .select({
        id: articles.id,
        feedId: articles.feedId,
        title: articles.title,
        author: articles.author,
        url: articles.url,
        publishDate: articles.publishDate,
        starred: articles.starred,
        readLater: articles.readLater,
        excerpt: articles.excerpt,
        fullText: articles.fullText,
      })
      .from(articles)
      .where(and(eq(articles.userId, userId), or(eq(articles.starred, true), eq(articles.readLater, true)))),
  chats: rowsOf(askThreads, userId),
  chatMessages: rowsOf(askMessages, userId),
  remembered: rowsOf(askMemory, userId),
  briefFeedback: rowsOf(briefFeedback, userId),
});
