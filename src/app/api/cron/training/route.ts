import { jobRoute } from "@/lib/jobs/lease";
import { tendPlans } from "@/modules/body";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

/** Every 30 minutes, by src/lib/jobs: drafts next week on a Sunday, and looks the plan over in the morning. */
export const GET = jobRoute("/api/cron/training", async () => ({ body: await tendPlans() }));
