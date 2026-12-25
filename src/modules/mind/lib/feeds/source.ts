import "server-only";
import { count, eq, max, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { quietFor, type Source } from "@/lib/sources";
import { count as plural } from "@/lib/ui/count";
import { feeds } from "@/modules/mind/db/schema";

/** Feeds are read every two hours. */
const FEED_HOURS = 12;

export async function mindSources(userId: string): Promise<Source[]> {
  const [row] = await db
    .select({ all: count(), broken: sql<number>`count(${feeds.lastError})::int`, at: max(feeds.lastFetchedAt) })
    .from(feeds)
    .where(eq(feeds.userId, userId));
  const quiet = quietFor(row.at, FEED_HOURS);
  return [
    {
      id: "feeds",
      name: "Feeds",
      state: !row.all ? "off" : quiet || row.broken === row.all ? "problem" : "working",
      at: row.at,
      says: !row.all
        ? "News and blogs you like, collected for you. A minute to pick a few."
        : quiet
          ? "Nothing new has been fetched for a while."
          : row.broken
            ? `${row.broken} of ${plural(row.all, "feed")} couldn't be read last time.`
            : null,
      href: !row.all ? "/feeds?find=1" : row.broken ? "/feeds?fix" : "/feeds",
    },
  ];
}
