import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  articles,
  directoryFolders,
  directoryItems,
  feeds,
  folders,
  readingSessions,
} from "@/modules/mind/db/schema";
import { isPlausibleDay, type ReadingEntry, WHOLE } from "./reading-entry";

/**
 * Adds reported reading time to the user's daily totals. Items that aren't the
 * user's (or no longer exist) are skipped. The title and folder are copied in
 * because read articles are purged after 30 days and the time must outlive them.
 */
export async function recordReading(userId: string, entries: ReadingEntry[], now = new Date()) {
  // One row per item and day: a statement can't upsert the same row twice.
  const merged = new Map<string, ReadingEntry>();
  for (const e of entries) {
    if (!isPlausibleDay(e.day, now)) continue;
    const key = `${e.kind}:${e.id}:${e.day}`;
    const seen = merged.get(key);
    merged.set(key, seen ? { ...seen, seconds: seen.seconds + e.seconds } : e);
  }
  const valid = [...merged.values()];
  const ids = (kind: ReadingEntry["kind"]) => [
    ...new Set(valid.filter((e) => e.kind === kind).map((e) => e.id)),
  ];
  const articleIds = ids("article");
  const itemIds = ids("directory_item");

  const [articleRows, itemRows] = await Promise.all([
    articleIds.length
      ? db
          .select({ id: articles.id, title: articles.title, folder: folders.name })
          .from(articles)
          .leftJoin(feeds, eq(articles.feedId, feeds.id))
          .leftJoin(folders, eq(feeds.folderId, folders.id))
          .where(and(eq(articles.userId, userId), inArray(articles.id, articleIds)))
      : [],
    itemIds.length
      ? db
          .select({
            id: directoryItems.id,
            title: directoryItems.title,
            folder: directoryFolders.name,
          })
          .from(directoryItems)
          .leftJoin(directoryFolders, eq(directoryItems.folderId, directoryFolders.id))
          .where(and(eq(directoryItems.userId, userId), inArray(directoryItems.id, itemIds)))
      : [],
  ]);
  const known = new Map<string, { title: string; folder: string | null }>([
    ...Object.entries(WHOLE).map(([kind, { id, title }]) => [`${kind}:${id}`, { title, folder: null }] as const),
    ...articleRows.map((r) => [`article:${r.id}`, r] as const),
    ...itemRows.map((r) => [`directory_item:${r.id}`, r] as const),
  ]);

  const values = valid.flatMap((e) => {
    const item = known.get(`${e.kind}:${e.id}`);
    if (!item) return [];
    return {
      userId,
      itemKind: e.kind,
      itemId: e.id,
      day: e.day,
      activeSeconds: Math.min(e.seconds, 86_400),
      title: item.title,
      folderName: item.folder,
    };
  });
  if (values.length === 0) return;

  await db
    .insert(readingSessions)
    .values(values)
    .onConflictDoUpdate({
      target: [
        readingSessions.userId,
        readingSessions.day,
        readingSessions.itemKind,
        readingSessions.itemId,
      ],
      set: {
        activeSeconds: sql`least(86400, ${readingSessions.activeSeconds} + excluded.active_seconds)`,
        title: sql`excluded.title`,
        folderName: sql`excluded.folder_name`,
        updatedAt: sql`now()`,
      },
    });
}
