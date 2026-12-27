import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { feeds, folders } from "@/modules/mind/db/schema";
import { feedAddress } from "@/modules/mind/lib/feeds/address";
import type { OpmlFeed, OpmlImport } from "./import";

/** Far more than anyone reads, and few enough to go through in one go. */
export const MOST_SITES = 1_000;

export type Followed = { added: string[]; foldersCreated: number; skipped: number; unusable: number };

/** Follows every site in a list from another reader, in its folders. All of it or none. Reads none of them yet. */
export async function followAll(userId: string, list: OpmlImport): Promise<Followed> {
  const sites = new Map<string, { feed: OpmlFeed; folder: string | null }>();
  let unusable = 0;
  let twice = 0;
  const take = (feed: OpmlFeed, folder: string | null) => {
    const url = feedAddress(feed.url);
    if (!url) unusable++;
    else if (sites.has(url)) twice++;
    else sites.set(url, { feed, folder });
  };
  for (const feed of list.rootFeeds) take(feed, null);
  for (const folder of list.folders) for (const feed of folder.feeds) take(feed, folder.name);
  if (sites.size === 0) return { added: [], foldersCreated: 0, skipped: 0, unusable };

  return db.transaction(async (tx) => {
    const names = [...new Set([...sites.values()].flatMap((s) => s.folder ?? []))];
    const made = names.length
      ? await tx.insert(folders).values(names.map((name) => ({ userId, name }))).onConflictDoNothing().returning({ id: folders.id })
      : [];
    const theirs = names.length
      ? await tx.select({ id: folders.id, name: folders.name }).from(folders).where(and(eq(folders.userId, userId), inArray(folders.name, names)))
      : [];
    const folderId = new Map(theirs.map((f) => [f.name, f.id]));

    const added = await tx
      .insert(feeds)
      .values(
        [...sites].map(([url, { feed, folder }]) => ({
          userId,
          url,
          title: feed.title,
          siteUrl: feed.siteUrl,
          folderId: folder === null ? null : folderId.get(folder),
        })),
      )
      .onConflictDoNothing({ target: [feeds.userId, feeds.url] })
      .returning({ id: feeds.id });
    return { added: added.map((f) => f.id), foldersCreated: made.length, skipped: sites.size - added.length + twice, unusable };
  });
}
