import { isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { jobRoute } from "@/lib/jobs/lease";
import { report } from "@/lib/problems/report";
import { backfillEmbeddings } from "@/modules/mind/lib/embeddings/backfill";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

/**
 * Every 6 hours, by src/lib/jobs: prepares anything not searchable yet, for
 * everyone. Cheap when there's nothing to do.
 */
export const GET = jobRoute("/api/embeddings/cron-backfill", async (request) => {
  const limit = Math.min(Number(request.nextUrl.searchParams.get("limit")) || 500, 2000);
  const users = await db.select({ id: profiles.id }).from(profiles).where(isNull(profiles.sampleOf));
  const embedded = { articles: 0, chunks: 0, notes: 0 };
  // One unreadable item is no reason to run again; a person, or everything, failing is.
  let [failed, missed] = [0, 0];
  for (const { id } of users) {
    try {
      const r = await backfillEmbeddings(id, limit);
      embedded.articles += r.articlesEmbedded;
      embedded.chunks += r.chunksEmbedded;
      embedded.notes += r.notesEmbedded;
      failed += r.failed;
    } catch (err) {
      missed += 1;
      report("Scheduled: preparing search", err, { userId: id });
    }
  }
  const nothing = failed > 0 && embedded.articles + embedded.chunks + embedded.notes === 0;
  return {
    body: { users: users.length, embedded, failed, missed },
    problem: missed || nothing ? `Search couldn't be prepared: ${missed} people missed, ${failed} items failed` : null,
  };
});
