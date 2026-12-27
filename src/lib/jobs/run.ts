import "server-only";
import { and, eq, lt, lte, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { jobRuns } from "@/lib/db/schema";
import { report } from "@/lib/problems/report";
import { free } from "./lease";
import { FIRST_RETRY_MINUTES, LANES, TRIES, turnOf, type Job } from "./turns";

/**
 * Takes the job's current turn, or takes it again when it failed or was cut off.
 * Null when there is nothing to do, or another copy of the app is doing it.
 */
export async function takeTurn(job: Job, now = new Date()): Promise<Date | null> {
  const turn = turnOf(job, now);
  const tries = sql<number>`case when ${jobRuns.turn} < excluded.turn then 0 else ${jobRuns.tries} end`;
  const retry = { done: false, retryAt: sql`now() + make_interval(mins => (${FIRST_RETRY_MINUTES}::int * power(3, ${tries}))::int)` };
  const taken = await db
    .insert(jobRuns)
    .values({ name: job.path, turn, tries: 1, done: false, retryAt: sql`now() + make_interval(mins => ${FIRST_RETRY_MINUTES}::int)` })
    .onConflictDoUpdate({
      target: jobRuns.name,
      set: { turn, tries: sql`(${tries}) + 1`, ...retry },
      setWhere: and(
        free,
        or(
          lt(jobRuns.turn, turn),
          and(
            eq(jobRuns.turn, turn),
            eq(jobRuns.done, false),
            lt(jobRuns.tries, TRIES),
            lte(sql`coalesce(${jobRuns.retryAt}, now())`, sql`now()`),
          ),
        ),
      ),
    })
    .returning({ turn: jobRuns.turn });
  return taken[0]?.turn ?? null;
}

/** Called over HTTP, so a job runs the same way here, from GitHub or by hand. */
async function call(job: Job, turn: Date, address: string, secret: string) {
  const res = await fetch(`${address}${job.path}?turn=${turn.toISOString()}`, {
    headers: { Authorization: `Bearer ${secret}` },
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(10 * 60_000),
  });
  const said = (await res.text()).slice(0, 300);
  // One with a reference is in the problems list already.
  if (!res.ok && !said.includes('"reference"')) throw new Error(`${job.path} answered ${res.status}: ${said}`);
  // These look every five minutes and mostly find nothing to do.
  if (job.path !== "/api/cron/checkin" && job.path !== "/api/cron/messages") console.log(`[jobs] ${job.path} ${said}`);
}

/** Looks once a minute for jobs whose turn has come. */
export function startJobs(address: string, secret: string) {
  for (const lane of LANES) {
    let busy = false;
    setInterval(async () => {
      if (busy) return;
      busy = true;
      for (const job of lane) {
        try {
          const turn = await takeTurn(job);
          if (turn) await call(job, turn, address, secret);
        } catch (err) {
          report(`Scheduled: ${job.path.split("/").at(-1)}`, err);
        }
      }
      busy = false;
    }, 60_000);
  }
}
