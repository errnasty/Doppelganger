import { jobRoute } from "@/lib/jobs/lease";
import { report } from "@/lib/problems/report";
import { forgetOldEmails, refreshRates, syncAllBrokers } from "@/modules/money";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

/**
 * Daily, by src/lib/jobs: exchange rates, everyone's brokers, and what bank
 * alerts no longer need to keep. A person's own problem (an expired token) is
 * shown to them in Money → Investments and doesn't fail the job.
 */
export const GET = jobRoute("/api/cron/money", async () => {
  const parts = { rates: refreshRates(), brokers: syncAllBrokers(), emailsCleared: forgetOldEmails() };
  const results = await Promise.allSettled(Object.values(parts));
  const missed: string[] = [];
  const body = Object.fromEntries(
    Object.keys(parts).map((name, i) => {
      const result = results[i];
      if (result.status === "fulfilled") return [name, result.value];
      missed.push(name);
      return [name, `failed, reference ${report(`Scheduled: ${name}`, result.reason)}`];
    }),
  );
  return { body, problem: missed.length ? `Couldn't finish: ${missed.join(", ")}` : null };
});
