"use server";

import { isDuplicate } from "@/lib/db/errors";
import { failed } from "@/lib/problems/report";
import { and, asc, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { articles, feeds, folders, storyClusters } from "@/modules/mind/db/schema";
import { requireUser } from "@/lib/auth";
import { fetchAndParseFeed } from "@/modules/mind/lib/rss/parser";
import { bustUnreadCounts, syncFeed, syncUserFeeds } from "@/modules/mind/lib/rss/sync";
import { parseOpml } from "@/modules/mind/lib/opml/import";
import { feedAddress } from "@/modules/mind/lib/feeds/address";
import { unfollow } from "@/modules/mind/lib/feeds/unfollow";
import { findAddress } from "@/modules/mind/lib/feeds/find-address";
import { parseFeedSort, type FeedSort } from "@/modules/mind/lib/feeds/sort";

const AddFeedSchema = z.object({
  url: z.string().transform((typed, ctx) => {
    const url = feedAddress(typed);
    if (!url) ctx.addIssue({ code: "custom", message: "That isn't a web address. Try one like example.com/feed." });
    return url ?? z.NEVER;
  }),
  folderId: z.string().uuid().nullish(),
});

export type AddFeedResult =
  | { ok: true; feedId: string; inserted: number }
  | { ok: false; error: string };

export async function addFeedAction(input: { url: string; folderId?: string | null }): Promise<AddFeedResult> {
  const parsed = AddFeedSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };

  const { user } = await requireUser();
  const { url, folderId } = parsed.data;

  try {
    const meta = await fetchAndParseFeed(url);

    const [inserted] = await db
      .insert(feeds)
      .values({
        userId: user.id,
        url,
        title: meta.title,
        description: meta.description,
        siteUrl: meta.siteUrl,
        iconUrl: meta.iconUrl,
        folderId: folderId ?? null,
      })
      .onConflictDoNothing({ target: [feeds.userId, feeds.url] })
      .returning({ id: feeds.id });

    if (!inserted) {
      const [existing] = await db
        .select({ id: feeds.id })
        .from(feeds)
        .where(and(eq(feeds.userId, user.id), eq(feeds.url, url)))
        .limit(1);
      if (existing) {
        const sync = await syncFeed(existing.id, user.id);
        revalidatePath("/feeds");
        return { ok: true, feedId: existing.id, inserted: sync.inserted };
      }
      return { ok: false, error: "Failed to add feed" };
    }

    const sync = await syncFeed(inserted.id, user.id);
    revalidatePath("/feeds");
    return { ok: true, feedId: inserted.id, inserted: sync.inserted };
  } catch (err) {
    // The site's fault nearly always: no feed there, or it turned us away.
    console.warn("addFeedAction:", err instanceof Error ? err.message : err);
    return { ok: false, error: "There's no feed at that address. Check it, or search for the site under Find sites to follow." };
  }
}

export async function deleteFeedAction(feedId: string) {
  const { user } = await requireUser();
  await unfollow(user.id, feedId);
  bustUnreadCounts(user.id);
  revalidatePath("/feeds");
}

export async function syncFeedAction(feedId: string) {
  const { user } = await requireUser();
  const result = await syncFeed(feedId, user.id);
  bustUnreadCounts(user.id);
  revalidatePath("/feeds");
  return result;
}

/** Looks on the site for where a feed that stopped working has gone. */
export async function findFeedAddressAction(feedId: string) {
  const { user } = await requireUser();
  const [feed] = await db
    .select({ url: feeds.url, siteUrl: feeds.siteUrl })
    .from(feeds)
    .where(and(eq(feeds.id, feedId), eq(feeds.userId, user.id)));
  return feed ? findAddress(feed) : null;
}

/** Points a feed somewhere else. What it already brought in stays. */
export async function changeFeedAddressAction(feedId: string, address: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const { user } = await requireUser();
  if (!/^https?:/.test(address) || !URL.canParse(address)) return { ok: false, error: "That isn't a web address." };
  const there = await fetchAndParseFeed(address).catch(() => null);
  if (!there) return { ok: false, error: "There's no feed at that address." };
  try {
    await db
      .update(feeds)
      .set({ url: address, etag: null, lastModified: null })
      .where(and(eq(feeds.id, feedId), eq(feeds.userId, user.id)));
  } catch (err) {
    if (isDuplicate(err)) return { ok: false, error: "You already follow that one, so you can unfollow this." };
    throw err;
  }
  const { errored } = await syncFeed(feedId, user.id);
  bustUnreadCounts(user.id);
  revalidatePath("/feeds");
  return errored ? { ok: false, error: "That address stopped answering. Try again later." } : { ok: true };
}

export type SyncAllResult =
  | { ok: true; synced: number; failed: number; remaining: number }
  | { ok: false; alreadyRunning: true }
  | { ok: false; error: string };

/**
 * Sync all of the current user's feeds, batched + concurrency-limited.
 *
 * Guards against the "user smashes the button" problem with an atomic DB lock:
 * a single conditional UPDATE acquires `profiles.is_syncing`. If another sync
 * is already in flight (and started < 5 min ago), this no-ops with
 * alreadyRunning. The lock is always released in `finally`.
 */
export async function syncAllAction(): Promise<SyncAllResult> {
  const { user } = await requireUser();

  // Atomic lock acquire: only succeeds if not currently syncing, or the
  // previous sync is stale (>5 min — covers a crashed run that never cleared).
  //
  // The lock is best-effort: if the is_syncing/sync_started_at columns don't
  // exist yet (migration 0005 not run), we degrade gracefully and sync WITHOUT
  // the lock instead of crashing the whole server action. `lockHeld` tracks
  // whether we actually acquired it so `finally` only releases when needed.
  let lockHeld = false;
  try {
    const acquired = (await db.execute(sql`
      update profiles
      set is_syncing = true, sync_started_at = now()
      where id = ${user.id}
        and (is_syncing = false or sync_started_at < now() - interval '5 minutes')
      returning id
    `)) as unknown as Array<{ id: string }>;

    if (acquired.length === 0) {
      return { ok: false, alreadyRunning: true };
    }
    lockHeld = true;
  } catch (err) {
    // Lock columns missing or DB hiccup — log and proceed without the lock.
    console.warn(
      "Sync lock unavailable, proceeding without it:",
      err instanceof Error ? err.message : err,
    );
  }

  try {
    const summary = await syncUserFeeds(user.id);
    revalidatePath("/feeds");
    return {
      ok: true,
      synced: summary.ok,
      failed: summary.failed,
      remaining: Math.max(0, summary.total - summary.processed),
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Sync failed" };
  } finally {
    if (lockHeld) {
      try {
        await db
          .update(profiles)
          .set({ isSyncing: false })
          .where(eq(profiles.id, user.id));
      } catch {
        // Releasing the lock is best-effort; the 5-min staleness check covers us.
      }
    }
  }
}

const MarkReadSchema = z.object({
  articleIds: z.array(z.string().uuid()).min(1),
  status: z.enum(["read", "unread", "archived"]),
});

export async function setReadStatusAction(input: { articleIds: string[]; status: "read" | "unread" | "archived" }) {
  const parsed = MarkReadSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Invalid input" };

  const { user } = await requireUser();
  await db
    .update(articles)
    .set({ readStatus: parsed.data.status })
    .where(and(eq(articles.userId, user.id), inArray(articles.id, parsed.data.articleIds)));
  bustUnreadCounts(user.id);

  // NOTE: intentionally no revalidatePath here — the UI already updates
  // optimistically and the unread sidebar counts can lag until the next
  // genuine navigation. This makes opening articles instant.
  return { ok: true as const };
}

export async function toggleStarredAction(articleId: string, starred: boolean) {
  const { user } = await requireUser();
  await db
    .update(articles)
    .set({ starred })
    .where(and(eq(articles.id, articleId), eq(articles.userId, user.id)));
  // Same as above — UI is already optimistic.
}

/**
 * Add/remove articles from the "Read later" queue (distinct from starred).
 * Accepts a list so it works for a single Daily-Brief save or a bulk action.
 */
export async function setReadLaterAction(input: { articleIds: string[]; readLater: boolean }) {
  if (!Array.isArray(input.articleIds) || input.articleIds.length === 0) {
    return { ok: false as const, error: "No articles" };
  }
  const { user } = await requireUser();
  await db
    .update(articles)
    .set({ readLater: input.readLater })
    .where(and(eq(articles.userId, user.id), inArray(articles.id, input.articleIds)));
  return { ok: true as const };
}

const CreateFolderSchema = z.object({ name: z.string().trim().min(1).max(60) });

export async function createFolderAction(name: string) {
  const parsed = CreateFolderSchema.safeParse({ name });
  if (!parsed.success) return { ok: false as const, error: "Folder name required" };

  const { user } = await requireUser();
  try {
    const [row] = await db
      .insert(folders)
      .values({ userId: user.id, name: parsed.data.name })
      .returning({ id: folders.id });
    revalidatePath("/feeds");
    return { ok: true as const, folderId: row.id };
  } catch (err) {
    if (isDuplicate(err)) return { ok: false as const, error: "Folder already exists" };
    return { ok: false as const, error: await failed("New folder", err, "Couldn't add the folder") };
  }
}

export async function moveFeedToFolderAction(feedId: string, folderId: string | null) {
  const { user } = await requireUser();
  await db
    .update(feeds)
    .set({ folderId })
    .where(and(eq(feeds.id, feedId), eq(feeds.userId, user.id)));
  // Articles carry their own folderId (set to the feed's folder at sync time and
  // used by the folder view's filter). Without re-stamping them here, moving a
  // feed left all its existing articles under the OLD folder — the new folder
  // showed nothing. Keep them in sync with the feed's new home.
  await db
    .update(articles)
    .set({ folderId })
    .where(and(eq(articles.feedId, feedId), eq(articles.userId, user.id)));
  revalidatePath("/feeds");
}

export async function renameFeedAction(feedId: string, title: string) {
  const trimmed = title.trim();
  if (!trimmed) return { ok: false as const, error: "Name required" };
  const { user } = await requireUser();
  await db
    .update(feeds)
    .set({ title: trimmed })
    .where(and(eq(feeds.id, feedId), eq(feeds.userId, user.id)));
  revalidatePath("/feeds");
  return { ok: true as const };
}

export async function renameFolderAction(folderId: string, name: string) {
  const trimmed = name.trim();
  if (!trimmed) return { ok: false as const, error: "Name required" };
  const { user } = await requireUser();
  await db
    .update(folders)
    .set({ name: trimmed })
    .where(and(eq(folders.id, folderId), eq(folders.userId, user.id)));
  revalidatePath("/feeds");
  return { ok: true as const };
}

export async function deleteFolderAction(folderId: string) {
  const { user } = await requireUser();
  await db
    .update(feeds)
    .set({ folderId: null })
    .where(and(eq(feeds.folderId, folderId), eq(feeds.userId, user.id)));
  await db
    .delete(folders)
    .where(and(eq(folders.id, folderId), eq(folders.userId, user.id)));
  revalidatePath("/feeds");
}

export async function markFolderReadAction(folderId: string) {
  const { user } = await requireUser();
  const folderFeedIds = (
    await db
      .select({ id: feeds.id })
      .from(feeds)
      .where(and(eq(feeds.folderId, folderId), eq(feeds.userId, user.id)))
  ).map((f) => f.id);
  if (folderFeedIds.length === 0) return;
  await db
    .update(articles)
    .set({ readStatus: "read" })
    .where(and(eq(articles.userId, user.id), inArray(articles.feedId, folderFeedIds)));
  bustUnreadCounts(user.id);
  revalidatePath("/feeds");
}

// ── Mark all read for the current view (entire scope, not just visible) ──

const MarkAllReadSchema = z.object({
  view: z.enum(["unread", "all", "starred", "readlater"]),
  feedId: z.string().uuid().nullish(),
  folderId: z.string().uuid().nullish(),
});

export async function markAllReadAction(input: {
  view: "unread" | "all" | "starred" | "readlater";
  feedId?: string | null;
  folderId?: string | null;
}): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  const parsed = MarkAllReadSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid input" };

  const { user } = await requireUser();
  const conds: SQL[] = [eq(articles.userId, user.id), eq(articles.readStatus, "unread")];

  if (parsed.data.feedId) {
    conds.push(eq(articles.feedId, parsed.data.feedId));
  } else if (parsed.data.folderId) {
    const ids = (
      await db
        .select({ id: feeds.id })
        .from(feeds)
        .where(and(eq(feeds.folderId, parsed.data.folderId), eq(feeds.userId, user.id)))
    ).map((f) => f.id);
    if (ids.length === 0) return { ok: true, count: 0 };
    conds.push(inArray(articles.feedId, ids));
  }
  if (parsed.data.view === "starred") {
    conds.push(eq(articles.starred, true));
  }
  if (parsed.data.view === "readlater") {
    conds.push(eq(articles.readLater, true));
  }

  const result = await db
    .update(articles)
    .set({ readStatus: "read" })
    .where(and(...conds))
    .returning({ id: articles.id });

  bustUnreadCounts(user.id);
  revalidatePath("/feeds");
  return { ok: true, count: result.length };
}

// ── Article search (title + excerpt, scoped to current view) ──

export type ArticleSearchResult = {
  id: string;
  title: string;
  excerpt: string | null;
  author: string | null;
  url: string;
  publishDate: Date | null;
  readStatus: "unread" | "read" | "archived";
  starred: boolean;
  readLater: boolean;
  wordCount: number | null;
  imageUrl: string | null;
  feedTitle: string;
  feedIconUrl: string | null;
  // Story columns, optional because only some of the queries returning this
  // shape join them: `loadMoreArticlesAction` does, so an appended page groups
  // and explains itself like the first one; full-text search does not, so its
  // results fall back to title matching and show no trending chip.
  clusterId?: string | null;
  sourceCount?: number | null;
  firstSeen?: Date | null;
  lastSeen?: Date | null;
  externalVolume?: number | null;
};

export async function searchArticlesAction(input: {
  query: string;
  view: "unread" | "all" | "starred" | "readlater";
  feedId?: string | null;
  folderId?: string | null;
}): Promise<ArticleSearchResult[]> {
  const q = input.query.trim();
  if (!q) return [];
  const { user } = await requireUser();

  const conds: SQL[] = [eq(articles.userId, user.id)];
  if (input.view === "starred") conds.push(eq(articles.starred, true));
  if (input.view === "readlater") conds.push(eq(articles.readLater, true));
  if (input.feedId) conds.push(eq(articles.feedId, input.feedId));
  else if (input.folderId) {
    const ids = (
      await db
        .select({ id: feeds.id })
        .from(feeds)
        .where(and(eq(feeds.folderId, input.folderId), eq(feeds.userId, user.id)))
    ).map((f) => f.id);
    if (ids.length === 0) return [];
    conds.push(inArray(articles.feedId, ids));
  }

  const pattern = `%${q.replace(/[%_]/g, "\\$&")}%`;
  const titleOrExcerpt = or(ilike(articles.title, pattern), ilike(articles.excerpt, pattern));
  if (titleOrExcerpt) conds.push(titleOrExcerpt);

  return db
    .select({
      id: articles.id,
      title: articles.title,
      excerpt: articles.excerpt,
      author: articles.author,
      url: articles.url,
      publishDate: articles.publishDate,
      readStatus: articles.readStatus,
      starred: articles.starred,
      readLater: articles.readLater,
      wordCount: articles.wordCount,
      imageUrl: articles.imageUrl,
      feedTitle: feeds.title,
      feedIconUrl: feeds.iconUrl,
    })
    .from(articles)
    .innerJoin(feeds, eq(feeds.id, articles.feedId))
    .where(and(...conds))
    .orderBy(desc(articles.publishDate))
    .limit(80);
}

// ── Infinite-scroll pagination ─────────────────────────────────────────
// Mirrors the initial query in feeds/page.tsx (same filters + sort) but with
// an offset, so the client can append further pages past the first 100.

const FEED_PAGE_SIZE = 100;

export async function loadMoreArticlesAction(input: {
  view: "unread" | "all" | "starred" | "readlater";
  feedId?: string | null;
  folderId?: string | null;
  sort?: FeedSort;
  offset: number;
}): Promise<{ items: ArticleSearchResult[]; hasMore: boolean }> {
  const { user } = await requireUser();
  const sort = parseFeedSort(input.sort);

  const where: SQL[] = [eq(articles.userId, user.id)];
  if (input.feedId) where.push(eq(articles.feedId, input.feedId));
  if (input.folderId) where.push(eq(articles.folderId, input.folderId));
  if (input.view === "unread") where.push(eq(articles.readStatus, "unread"));
  if (input.view === "starred") where.push(eq(articles.starred, true));
  if (input.view === "readlater") where.push(eq(articles.readLater, true));
  // MUST match feeds/page.tsx exactly, or offset paging skips or repeats rows
  // at every page boundary.
  const orderBy =
    sort === "oldest"
      ? [asc(articles.publishDate)]
      : sort === "trending"
        ? [desc(articles.trendScore), desc(articles.publishDate)]
        : [desc(articles.publishDate)];

  const rows = await db
    .select({
      id: articles.id,
      title: articles.title,
      excerpt: articles.excerpt,
      author: articles.author,
      url: articles.url,
      publishDate: articles.publishDate,
      readStatus: articles.readStatus,
      starred: articles.starred,
      readLater: articles.readLater,
      wordCount: articles.wordCount,
      imageUrl: articles.imageUrl,
      feedTitle: feeds.title,
      feedIconUrl: feeds.iconUrl,
      // Same story columns as the first page — an appended page has to be able
      // to group and explain itself exactly like the rows above it.
      clusterId: articles.clusterId,
      sourceCount: storyClusters.sourceCount,
      firstSeen: storyClusters.firstSeen,
      lastSeen: storyClusters.lastSeen,
      externalVolume: storyClusters.externalVolume,
    })
    .from(articles)
    .innerJoin(feeds, eq(feeds.id, articles.feedId))
    .leftJoin(storyClusters, eq(storyClusters.id, articles.clusterId))
    .where(and(...where))
    // id tiebreaker → a TOTAL order. publishDate is nullable + non-unique, so
    // without it offset paging skips/duplicates rows at page boundaries. MUST
    // match the initial query in feeds/page.tsx for offsets to line up.
    .orderBy(...orderBy, desc(articles.id))
    .limit(FEED_PAGE_SIZE)
    .offset(Math.max(0, input.offset));

  return { items: rows, hasMore: rows.length === FEED_PAGE_SIZE };
}

// ── Live feed discovery via Feedly's public search ──
// https://blog.feedly.com/feedly-cloud-api - the /v3/search/feeds endpoint is
// publicly callable without auth and returns ranked feed matches.

export type FeedSearchResult = {
  title: string;
  url: string;
  description: string;
  siteUrl: string | null;
  iconUrl: string | null;
  subscribers: number;
};

export async function searchFeedsAction(query: string): Promise<FeedSearchResult[]> {
  const q = query.trim();
  if (!q) return [];

  const { user } = await requireUser();

  let res: Response;
  try {
    res = await fetch(
      `https://cloud.feedly.com/v3/search/feeds?query=${encodeURIComponent(q)}&count=30`,
      { headers: { Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(10_000) },
    );
  } catch {
    return [];
  }
  if (!res.ok) return [];
  const data = (await res.json()) as { results?: Array<Record<string, unknown>> };
  const items = data.results ?? [];

  const existing = await db
    .select({ url: feeds.url })
    .from(feeds)
    .where(eq(feeds.userId, user.id));
  const followed = new Set(existing.map((f) => f.url));

  const results: FeedSearchResult[] = [];
  for (const item of items) {
    const feedId = typeof item.feedId === "string" ? item.feedId : "";
    const url = feedId.startsWith("feed/") ? feedId.slice(5) : "";
    if (!url || followed.has(url)) continue;
    results.push({
      title: typeof item.title === "string" ? item.title : "Untitled",
      url,
      description: typeof item.description === "string" ? item.description : "",
      siteUrl: typeof item.website === "string" ? item.website : null,
      iconUrl:
        (typeof item.iconUrl === "string" ? item.iconUrl : null) ??
        (typeof item.visualUrl === "string" ? item.visualUrl : null),
      subscribers: typeof item.subscribers === "number" ? item.subscribers : 0,
    });
  }
  return results;
}

export type OpmlImportResult = {
  ok: boolean;
  error?: string;
  foldersCreated: number;
  feedsAdded: number;
  feedsSkipped: number;
  feedsFailed: number;
};

/**
 * Imports an OPML file (e.g. Inoreader > Preferences > Import/Export > Export OPML).
 *
 * For each folder in the OPML: create it if it doesn't exist already.
 * For each feed: insert it (deduped on user_id + url), then schedule a sync.
 * Syncs run serially in the background so the action returns quickly with a summary.
 */
export async function importOpmlAction(formData: FormData): Promise<OpmlImportResult> {
  const file = formData.get("file");
  if (!file || !(file instanceof File)) {
    return { ok: false, error: "No file provided", foldersCreated: 0, feedsAdded: 0, feedsSkipped: 0, feedsFailed: 0 };
  }

  const { user } = await requireUser();
  const xml = await file.text();

  let parsed;
  try {
    parsed = parseOpml(xml);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to parse OPML",
      foldersCreated: 0, feedsAdded: 0, feedsSkipped: 0, feedsFailed: 0,
    };
  }

  // 1) Upsert folders
  const folderIds = new Map<string, string>();
  let foldersCreated = 0;
  for (const f of parsed.folders) {
    const existing = await db
      .select({ id: folders.id })
      .from(folders)
      .where(and(eq(folders.userId, user.id), eq(folders.name, f.name)))
      .limit(1);
    if (existing[0]) {
      folderIds.set(f.name, existing[0].id);
    } else {
      const [row] = await db
        .insert(folders)
        .values({ userId: user.id, name: f.name })
        .returning({ id: folders.id });
      folderIds.set(f.name, row.id);
      foldersCreated += 1;
    }
  }

  // 2) Insert feeds, dedup on (user_id, url)
  const insertList: { feedId: string; isNew: boolean }[] = [];
  let feedsSkipped = 0;
  const allFeeds = [
    ...parsed.rootFeeds.map((feed) => ({ feed, folderId: null as string | null })),
    ...parsed.folders.flatMap((f) =>
      f.feeds.map((feed) => ({ feed, folderId: folderIds.get(f.name) ?? null })),
    ),
  ];

  for (const { feed, folderId } of allFeeds) {
    const inserted = await db
      .insert(feeds)
      .values({
        userId: user.id,
        url: feed.url,
        title: feed.title,
        siteUrl: feed.siteUrl,
        folderId,
      })
      .onConflictDoNothing({ target: [feeds.userId, feeds.url] })
      .returning({ id: feeds.id });

    if (inserted[0]) {
      insertList.push({ feedId: inserted[0].id, isNew: true });
    } else {
      feedsSkipped += 1;
    }
  }

  // 3) Sync each new feed serially (fast first pass; cron will keep them fresh after)
  let feedsFailed = 0;
  for (const { feedId } of insertList) {
    const res = await syncFeed(feedId, user.id);
    if (res.errored) feedsFailed += 1;
  }

  revalidatePath("/feeds");
  return {
    ok: true,
    foldersCreated,
    feedsAdded: insertList.length,
    feedsSkipped,
    feedsFailed,
  };
}
