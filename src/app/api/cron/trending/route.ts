import { jobRoute } from "@/lib/jobs/lease";
import { runTrending } from "@/modules/mind/lib/trending/run";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

/**
 * Hourly, by src/lib/jobs. Separate from the feeds on purpose: a stuck pass here
 * must never stop new articles from arriving. The summary says `budgetExhausted`
 * when time ran out before everyone was scored; the next run goes on from there.
 */
export const GET = jobRoute("/api/cron/trending", async () => ({ body: await runTrending() }));
