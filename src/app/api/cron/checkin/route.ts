import { jobRoute } from "@/lib/jobs/lease";
import { sendReminders } from "@/modules/home";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Every 5 minutes, by src/lib/jobs. */
export const GET = jobRoute("/api/cron/checkin", async () => ({ body: await sendReminders() }));
