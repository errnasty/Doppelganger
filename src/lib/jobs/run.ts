import "server-only";
import { lt } from "drizzle-orm";
import { db } from "@/lib/db";
import { jobRuns } from "@/lib/db/schema";
import { report } from "@/lib/problems/report";
import { JOBS, turnOf, type Job } from "./turns";

/** Takes the job's current turn. False when it was taken before, here or by another copy of the app. */
export async function takeTurn(job: Job, now = new Date()): Promise<boolean> {
  const turn = turnOf(job, now);
  const taken = await db
    .insert(jobRuns)
    .values({ name: job.path, turn })
    .onConflictDoUpdate({ target: jobRuns.name, set: { turn }, setWhere: lt(jobRuns.turn, turn) })
    .returning({ name: jobRuns.name });
  return taken.length > 0;
}

/** Called over HTTP, so a job runs the same way here, from GitHub or by hand. */
async function call(job: Job, address: string, secret: string) {
  const res = await fetch(address + job.path, {
    headers: { Authorization: `Bearer ${secret}` },
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(10 * 60_000),
  });
  const said = (await res.text()).slice(0, 300);
  if (!res.ok) throw new Error(`${job.path} answered ${res.status}: ${said}`);
  // The reminder looks every five minutes and mostly finds nothing to do.
  if (job.path !== JOBS[0].path) console.log(`[jobs] ${job.path} ${said}`);
}

/** Looks once a minute for jobs whose turn has come. */
export function startJobs(address: string, secret: string) {
  // The reminder has its own lane: it shouldn't wait for a long feed sync.
  const [reminder, ...rest] = JOBS;
  for (const lane of [[reminder], rest]) {
    let busy = false;
    setInterval(async () => {
      if (busy) return;
      busy = true;
      for (const job of lane) {
        try {
          if (await takeTurn(job)) await call(job, address, secret);
        } catch (err) {
          report(`Scheduled: ${job.path.split("/").at(-1)}`, err);
        }
      }
      busy = false;
    }, 60_000);
  }
}
