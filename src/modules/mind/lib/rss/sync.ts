import { describe } from "@/lib/problems/describe";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { turns } from "@/lib/turns";
import { profiles } from "@/lib/db/schema";
import { articles, feeds } from "@/modules/mind/db/schema";
import { RETENTION_DAYS } from "@/modules/mind/lib/feeds/retention";
import { isWaiting } from "@/modules/mind/lib/feeds/unread";
import { expireStaleArticleEmbeddings } from "@/modules/mind/lib/embeddings/backfill";
import { fetchAndParseFeed } from "@/modules/mind/lib/rss/parser";

export type SyncResult = {
  feedId: string;
  inserted: number;
  skipped: number;
  errored: boolean;
  error?: string;
};

/**
 * The feed as it is when its news is stored, kept from changing until that is
 * done. Reading a site takes seconds: meanwhile it can be renamed, moved,
 * unfollowed or given another address, and then what was read isn't its own.
 */
const stillAt = (feed: typeof feeds.$inferSelect) => and(eq(feeds.id, feed.id), eq(feeds.userId, feed.userId), eq(feeds.url, feed.url));

/** Fetches a single feed and upserts new articles. Idempotent: existing (feed_id, guid) rows are skipped. */
export async function syncFeed(feedId: string, userId: string): Promise<SyncResult> {
  const [feed] = await db
    .select()
    .from(feeds)
    .where(and(eq(feeds.id, feedId), eq(feeds.userId, userId)))
    .limit(1);

  if (!feed) {
    return { feedId, inserted: 0, skipped: 0, errored: true, error: "Feed not found" };
  }
  // The sites in the sample data (src/modules/mind/sample.ts) are made up.
  if (new URL(feed.url).hostname.endsWith(".example")) return { feedId, inserted: 0, skipped: 0, errored: false };

  try {
    const parsed = await fetchAndParseFeed(feed.url, {
      etag: feed.etag,
      lastModified: feed.lastModified,
    });

    // 304 Not Modified — origin says nothing changed. Skip parse + insert
    // entirely; just stamp lastFetchedAt so staleness ordering moves on.
    if ("notModified" in parsed) {
      await db
        .update(feeds)
        .set({ lastFetchedAt: new Date(), lastError: null })
        .where(stillAt(feed));
      return { feedId, inserted: 0, skipped: 0, errored: false };
    }

    // NOTE: auto-embedding on sync was removed — it caused the server action
    // to time out when syncing many feeds (hundreds of parallel Voyage calls).
    // Run POST /api/embeddings/backfill periodically (or from the Ask UI) to
    // populate embeddings for new content.
    return await storing(() =>
      db.transaction(async (tx) => {
        const [now] = await tx.select().from(feeds).where(stillAt(feed)).for("update");
        if (!now) return { feedId, inserted: 0, skipped: parsed.items.length, errored: false };

        const rows = parsed.items.map((item) => ({
          userId,
          feedId,
          folderId: now.folderId,
          guid: item.guid,
          url: item.url,
          title: item.title,
          author: item.author,
          excerpt: item.excerpt,
          publishDate: item.publishDate,
          imageUrl: item.imageUrl,
          wordCount: item.content ? item.content.split(/\s+/).length : null,
        }));
        const added = rows.length
          ? await tx
              .insert(articles)
              .values(rows)
              .onConflictDoNothing({ target: [articles.feedId, articles.guid] })
              .returning({ id: articles.id })
          : [];

        await tx
          .update(feeds)
          .set({
            lastFetchedAt: new Date(),
            lastError: null,
            title: now.title === now.url ? parsed.title : now.title,
            siteUrl: now.siteUrl ?? parsed.siteUrl ?? null,
            iconUrl: now.iconUrl ?? parsed.iconUrl ?? null,
            description: now.description ?? parsed.description ?? null,
            // Persist the response validators for next sync's conditional GET.
            etag: parsed.etag ?? null,
            lastModified: parsed.lastModified ?? null,
          })
          .where(eq(feeds.id, feedId));
        return { feedId, inserted: added.length, skipped: rows.length - added.length, errored: false };
      }),
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    await db
      .update(feeds)
      .set({ lastFetchedAt: new Date(), lastError: message })
      .where(stillAt(feed));
    return { feedId, inserted: 0, skipped: 0, errored: true, error: message };
  }
}

// Max sites read concurrently. Feeds are network-bound (each is a remote
// fetch+parse), so the worker mostly idles on I/O — higher concurrency cuts
// wall-clock sharply. With conditional GET most feeds return a bodyless 304, so
// each slot frees fast; 24 stays well within socket/memory limits.
const SYNC_BATCH = 24;

// All of this is for the whole app, not for each person who presses Sync. Six
// of them would otherwise read 144 sites at once, ask one site for six things
// at the same moment, and leave no database connection for anyone else.
const KEY = Symbol.for("doppelganger.feeds");
const shared = globalThis as { [KEY]?: { reading: ReturnType<typeof turns>; storing: ReturnType<typeof turns>; sites: Map<string, { turn: ReturnType<typeof turns>; wanted: number }> } };
const { reading, storing, sites: busy } = (shared[KEY] ??= { reading: turns(SYNC_BATCH), storing: turns(4), sites: new Map() });

/** One thing at a time from the same site, whoever wants it. */
async function atSite<T>(host: string, work: () => Promise<T>): Promise<T> {
  const site = busy.get(host) ?? { turn: turns(1), wanted: 0 };
  busy.set(host, site);
  site.wanted++;
  try {
    return await site.turn(() => reading(work));
  } finally {
    if (--site.wanted === 0) busy.delete(host);
  }
}

// Wall-clock budget per invocation, held a minute under Railway's 5-minute
// no-data request cutoff. We stop starting new batches past this and return a
// partial 200; the next run picks up where we left off because feeds are synced
// oldest-first. At the old 8-second serverless ceiling a large feed list needed
// many cron passes to get through one lap, so the tail was always stale.
const SYNC_BUDGET_MS = 240_000;

type Listed = { id: string; userId: string; url: string };

const hostOf = (url: string) => (URL.canParse(url) ? new URL(url).host : url);

/** Feeds from one site together, in the order they came. */
export function bySite<T extends { url: string }>(list: T[]): T[][] {
  const sites = new Map<string, T[]>();
  for (const feed of list) {
    const host = hostOf(feed.url);
    sites.set(host, [...(sites.get(host) ?? []), feed]);
  }
  return [...sites.values()];
}

/**
 * Reads many sites at once, but only one feed of each at a time: asked for six
 * at the same moment, a site answers "too many requests". Stops starting new
 * ones when the time is up; the next run goes on with the oldest.
 */
async function runSyncBatched(feedList: Listed[]): Promise<SyncResult[]> {
  const start = Date.now();
  const results: SyncResult[] = [];
  const sites = bySite(feedList);
  const reader = async () => {
    for (let site = sites.shift(); site; site = sites.shift()) {
      for (const feed of site) {
        // Looked at once it's this feed's turn, which can take a while.
        const late = () => Date.now() - start > SYNC_BUDGET_MS;
        if (late()) return;
        const result = await atSite(hostOf(feed.url), async () => (late() ? null : syncFeed(feed.id, feed.userId))).catch((err) => ({
          feedId: feed.id,
          inserted: 0,
          skipped: 0,
          errored: true,
          error: err instanceof Error ? err.message : String(err),
        }));
        if (!result) return;
        results.push(result);
      }
    }
  };
  await Promise.all(Array.from({ length: SYNC_BATCH }, reader));
  return results;
}

/** How many failed for each reason, for the job's log. */
const reasons = (results: SyncResult[]) => {
  const tally: Record<string, number> = {};
  for (const r of results) if (r.errored) tally[r.error ?? "?"] = (tally[r.error ?? "?"] ?? 0) + 1;
  return tally;
};

// Oldest-synced feeds first, so each time-boxed run makes forward progress
// across the whole set instead of re-doing the same head every time.
const STALEST_FIRST = sql`last_fetched_at asc nulls first`;

/** Sync every feed in the database. Used by the cron route. */
export async function syncAllFeeds(): Promise<{ total: number; processed: number; ok: number; failed: number; why: Record<string, number>; results: SyncResult[] }> {
  const all = await db
    .select({ id: feeds.id, userId: feeds.userId, url: feeds.url })
    .from(feeds)
    .innerJoin(profiles, eq(profiles.id, feeds.userId))
    .where(isNull(profiles.sampleOf))
    .orderBy(STALEST_FIRST);
  const results = await runSyncBatched(all);
  await purgeOldReadArticles(); // global cleanup on the cron path
  // …and the vectors of articles the embedding policy no longer keeps one for.
  // Separate from the purge because it targets the opposite set: the purge
  // removes READ articles, this removes vectors from UNREAD ones nobody touched.
  await expireStaleArticleEmbeddings();
  return {
    total: all.length,
    processed: results.length,
    ok: results.filter((r) => !r.errored).length,
    failed: results.filter((r) => r.errored).length,
    why: reasons(results),
    results,
  };
}

/** Reads some of one person's feeds, such as those they have just brought in. */
export async function syncSomeFeeds(userId: string, feedIds: string[]): Promise<SyncResult[]> {
  if (feedIds.length === 0) return [];
  const some = await db
    .select({ id: feeds.id, userId: feeds.userId, url: feeds.url })
    .from(feeds)
    .where(and(eq(feeds.userId, userId), inArray(feeds.id, feedIds)));
  const results = await runSyncBatched(some);
  bustUnreadCounts(userId);
  return results;
}

/** Sync only one user's feeds (used by the in-app "Sync all" button). */
export async function syncUserFeeds(
  userId: string,
): Promise<{ total: number; processed: number; ok: number; failed: number; results: SyncResult[] }> {
  const all = await db
    .select({ id: feeds.id, userId: feeds.userId, url: feeds.url })
    .from(feeds)
    .where(eq(feeds.userId, userId))
    .orderBy(STALEST_FIRST);
  const results = await runSyncBatched(all);
  await purgeOldReadArticles(userId); // keep this user's table lean
  await expireStaleArticleEmbeddings(userId);
  bustUnreadCounts(userId); // new articles changed the counts
  return {
    total: all.length,
    processed: results.length,
    ok: results.filter((r) => !r.errored).length,
    failed: results.filter((r) => r.errored).length,
    results,
  };
}

// Retention: read/archived articles older than RETENTION_DAYS are purged so the
// table (and its indexes) stay lean — the main cause of "everything feels slow
// when I have a lot of articles". Starred, Read-Later and Directory-saved items
// are kept forever.
//
// The window lives in lib/feeds/retention.ts, not here, because every signal
// that counts articles has to be clamped to it — see that file for why a
// window longer than retention is biased rather than merely smaller.
const PURGE_BATCH = 2000;

/**
 * Delete a bounded batch of old, already-read articles. Bounded so one run
 * can't lock the table for long; repeated sync runs catch up. Optionally scoped
 * to a single user.
 *
 * "Kept" means every way a user can say keep this: starred, read-later, or
 * saved into the Directory. The Directory check is not optional —
 * directory_items.article_id is ON DELETE SET NULL, so deleting a saved
 * article does not remove the saved item, it hollows it out into a row with no
 * title, no url and no text, and takes its embedding with it. Unread articles
 * are never touched at any age.
 *
 * `cutoff` goes in as an ISO string, NOT a Date. drizzle has no column type to
 * encode against inside a raw sql`` template, so postgres-js receives the Date
 * object itself and throws "The \"string\" argument must be of type string";
 * the catch below then swallowed it, and this purge silently never ran.
 */
export async function purgeOldReadArticles(userId?: string): Promise<void> {
  const cutoff = new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const userCond = userId ? sql`and a.user_id = ${userId}` : sql``;
  try {
    await db.execute(sql`
      delete from articles
      where id in (
        select a.id from articles a
        where a.read_status in ('read', 'archived')
          and a.starred = false
          and a.read_later = false
          and a.created_at < ${cutoff}
          and not exists (
            select 1 from directory_items di where di.article_id = a.id
          )
          ${userCond}
        limit ${PURGE_BATCH}
      )
    `);
  } catch (err) {
    // Never let cleanup break a sync.
    console.warn("purgeOldReadArticles skipped:", describe(err).detail);
  }
}

/** Returns unread counts per feed and per folder for the given user in a single round trip. */
export async function getUnreadCounts(userId: string) {
  // One scan, two groupings — postgres-js returns the result as the array directly.
  type Row = { feed_id: string; folder_id: string | null; count: number };
  const rows = (await db.execute(sql`
    select feed_id, folder_id, count(*)::int as count
    from ${articles}
    where ${articles.userId} = ${userId} and ${isWaiting()}
    group by feed_id, folder_id
  `)) as unknown as Row[];

  const perFeed: Record<string, number> = {};
  const perFolder: Record<string, number> = {};
  for (const r of rows) {
    perFeed[r.feed_id] = (perFeed[r.feed_id] ?? 0) + r.count;
    const folderKey = r.folder_id ?? "__inbox__";
    perFolder[folderKey] = (perFolder[folderKey] ?? 0) + r.count;
  }
  return { perFeed, perFolder };
}

// Short-TTL cache for the unread-count scan, which runs on every Feeds
// navigation. The scan is O(unread) — at scale it was the main per-load cost.
// Counts can lag a few seconds; mutating actions call bustUnreadCounts() to
// refresh immediately where it matters (mark read, sync).
type CountsData = Awaited<ReturnType<typeof getUnreadCounts>>;
const countsCache = new Map<string, { at: number; data: Promise<CountsData> }>();
const COUNTS_TTL_MS = 15_000;

export async function getUnreadCountsCached(userId: string): Promise<CountsData> {
  const hit = countsCache.get(userId);
  if (hit && Date.now() - hit.at < COUNTS_TTL_MS) return hit.data;
  const data = getUnreadCounts(userId);
  // Kept from when counting starts: what is read meanwhile throws this one out,
  // rather than being covered by the older count once that is done.
  countsCache.set(userId, { at: Date.now(), data });
  for (const [id, { at }] of countsCache) if (Date.now() - at >= COUNTS_TTL_MS) countsCache.delete(id);
  data.catch(() => countsCache.get(userId)?.data === data && countsCache.delete(userId));
  return data;
}

/** Invalidate the cached unread counts for a user after a mutating action. */
export function bustUnreadCounts(userId: string): void {
  countsCache.delete(userId);
}
