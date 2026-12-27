import { jobRoute } from "@/lib/jobs/lease";
import { sendMessages } from "@/modules/home";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

/** Every 5 minutes, by src/lib/jobs: the morning, the result of an activity, and the week. */
export const GET = jobRoute("/api/cron/messages", async () => ({ body: await sendMessages() }));
