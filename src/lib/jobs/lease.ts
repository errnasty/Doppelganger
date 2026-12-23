import "server-only";
import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { and, eq, isNull, lt, or, sql } from "drizzle-orm";
import { checkCronAuth } from "@/lib/cron-auth";
import { db } from "@/lib/db";
import { jobRuns } from "@/lib/db/schema";
import { describe } from "@/lib/problems/describe";
import { report } from "@/lib/problems/report";
import { JOBS, turnOf, type JobPath } from "./turns";

/** How long a run may go silent before another may start, and how often it says it's alive. */
const HOLD = sql`now() + interval '3 minutes'`;
const BEAT_MS = 60_000;
/** A turn older than this is only history: the run is about now. */
const OLDEST_TURN_MS = 36 * 60 * 60_000;

/** Nobody holds the job, or whoever did was cut off. */
export const free = or(isNull(jobRuns.runningUntil), lt(jobRuns.runningUntil, sql`now()`));

/** Starts a run, wherever it was asked for. Null while another one is going. */
export async function startRun(path: JobPath): Promise<string | null> {
  const runId = randomUUID();
  const run = { runId, runningUntil: HOLD, startedAt: sql`now()` };
  const turn = turnOf(JOBS.find((j) => j.path === path)!, new Date());
  const got = await db
    .insert(jobRuns)
    .values({ name: path, turn, done: false, ...run })
    .onConflictDoUpdate({ target: jobRuns.name, set: run, setWhere: free })
    .returning({ name: jobRuns.name });
  return got.length ? runId : null;
}

const own = (path: JobPath, runId: string) => and(eq(jobRuns.name, path), eq(jobRuns.runId, runId));

const keepRun = (path: JobPath, runId: string) => db.update(jobRuns).set({ runningUntil: HOLD }).where(own(path, runId));

/** Lets go, and records how it went. Without a problem, the job's turn is done. */
export async function endRun(path: JobPath, runId: string, problem: string | null) {
  await db
    .update(jobRuns)
    .set({
      runId: null,
      runningUntil: null,
      finishedAt: sql`now()`,
      problem: problem?.slice(0, 300) ?? null,
      ...(problem === null ? { done: true, succeededAt: sql`now()` } : {}),
    })
    .where(own(path, runId));
}

export async function lastRun(path: JobPath) {
  const [row] = await db.select().from(jobRuns).where(eq(jobRuns.name, path));
  return row ?? null;
}

/** The moment a run is for: its turn when the app says which, otherwise now. */
function momentOf(request: NextRequest): Date {
  const turn = Date.parse(request.nextUrl.searchParams.get("turn") ?? "");
  const age = Date.now() - turn;
  return age >= 0 && age < OLDEST_TURN_MS ? new Date(turn) : new Date();
}

/** What a job did, and what of it still has to be done, if anything. */
export type JobResult = { body: object; problem?: string | null };

/**
 * A scheduled job's address. Only a caller with the secret gets in, one run goes
 * at a time whoever started it, and what went wrong is kept so it's tried again.
 */
export function jobRoute(path: JobPath, work: (request: NextRequest, at: Date) => Promise<JobResult>) {
  return async function GET(request: NextRequest): Promise<NextResponse> {
    const denied = checkCronAuth(request);
    if (denied) return denied;
    const runId = await startRun(path);
    if (!runId) return NextResponse.json({ skipped: "This job is already running." });
    const beat = setInterval(() => {
      keepRun(path, runId).catch((err) => console.warn(`[jobs] ${path} couldn't say it is still running: ${describe(err).detail}`));
    }, BEAT_MS);
    try {
      const { body, problem = null } = await work(request, momentOf(request));
      await endRun(path, runId, problem);
      return NextResponse.json(problem === null ? body : { ...body, problem }, { status: problem === null ? 200 : 500 });
    } catch (err) {
      const reference = report(`Scheduled: ${path.split("/").at(-1)}`, err);
      const { detail } = describe(err);
      await endRun(path, runId, `Reference ${reference}`).catch(() => {});
      return NextResponse.json({ error: detail, reference }, { status: 500 });
    } finally {
      clearInterval(beat);
    }
  };
}
