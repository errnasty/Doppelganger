import { jobRoute } from "@/lib/jobs/lease";
import { syncAllFeeds } from "@/modules/mind/lib/rss/sync";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

/**
 * Every 2 hours, by src/lib/jobs. One feed's failure is kept with that feed and
 * shown to whoever follows it, so it doesn't fail the job.
 */
export const GET = jobRoute("/api/cron/sync-feeds", async () => {
  const { total, ok, failed, why } = await syncAllFeeds();
  return { body: { total, ok, failed, why }, problem: total > 0 && ok === 0 ? `None of ${total} feeds could be read` : null };
});
