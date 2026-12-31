import { jobRoute } from "@/lib/jobs/lease";
import { report } from "@/lib/problems/report";
import { pruneProblems } from "@/lib/problems/store";
import { pruneVisits } from "@/lib/visits/store";
import { snapshotEveryone } from "@/modules/home";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

/** Nightly, by src/lib/jobs: hours, levels and the day's stats. A later try still saves them under that night. */
export const GET = jobRoute("/api/cron/snapshot", async (_request, at) => {
  await pruneProblems().catch((err) => void report("Scheduled: clearing old problems", err));
  await pruneVisits().catch((err) => void report("Scheduled: clearing old visits", err));
  const { people, failed, withoutBody } = await snapshotEveryone(at);
  const missed = [failed && `${failed} not updated`, withoutBody && `${withoutBody} without Strength and Stamina`].filter(Boolean);
  return { body: { people, failed, withoutBody }, problem: missed.length ? `Of ${people} people: ${missed.join(", ")}` : null };
});
