import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { jobRuns } from "@/lib/db/schema";
import { endRun, jobRoute, lastRun, startRun, type JobResult } from "./lease";
import { takeTurn } from "./run";
import { JOBS, TRIES } from "./turns";

const job = JOBS.find((j) => j.path === "/api/cron/trending")!;
const { path } = job;
const clear = () => db.delete(jobRuns).where(eq(jobRuns.name, path));
const set = (values: object) => db.update(jobRuns).set(values).where(eq(jobRuns.name, path));
const AGO = sql`now() - interval '1 minute'`;

beforeEach(clear);
afterAll(clear);

it("gives one turn to one taker, however many copies of the app ask at once", async () => {
  const now = new Date();
  const taken = await Promise.all(Array.from({ length: 8 }, () => takeTurn(job, now)));
  expect(taken.filter(Boolean)).toHaveLength(1);
});

it("lets one run go at a time, and another once it has ended", async () => {
  const runs = await Promise.all(Array.from({ length: 6 }, () => startRun(path)));
  const [mine, ...rest] = runs.filter(Boolean);
  expect(rest).toEqual([]);
  // Someone else's end changes nothing.
  await endRun(path, "00000000-0000-4000-8000-000000000000", null);
  expect(await startRun(path)).toBeNull();
  await endRun(path, mine!, null);
  expect(await lastRun(path)).toMatchObject({ done: true, problem: null, runId: null });
  expect(await startRun(path)).not.toBeNull();
});

it("takes over from a run that was cut off", async () => {
  await startRun(path);
  await set({ runningUntil: AGO });
  expect(await startRun(path)).not.toBeNull();
});

it("tries a failed turn again after a while, and gives up in the end", async () => {
  const now = new Date();
  const turn = await takeTurn(job, now);
  await endRun(path, (await startRun(path))!, "It broke");
  expect(await lastRun(path)).toMatchObject({ done: false, problem: "It broke", succeededAt: null });
  // Not straight away.
  expect(await takeTurn(job, now)).toBeNull();
  let tries = 1;
  for (; tries < 20; tries++) {
    await set({ retryAt: AGO });
    const again = await takeTurn(job, now);
    if (!again) break;
    expect(again).toEqual(turn);
  }
  expect(tries).toBe(TRIES);
});

it("leaves a finished turn alone", async () => {
  const now = new Date();
  await takeTurn(job, now);
  await endRun(path, (await startRun(path))!, null);
  await set({ retryAt: AGO });
  expect(await takeTurn(job, now)).toBeNull();
});

it("runs the work once when it's asked for twice, and keeps what went wrong", async () => {
  vi.stubEnv("CRON_SECRET", "only-for-this-test");
  vi.spyOn(console, "error").mockImplementation(() => {});
  const ask = (query = "") => new NextRequest(`http://localhost${path}${query}`, { headers: { Authorization: "Bearer only-for-this-test" } });
  let finish = (_: JobResult) => {};
  const work = vi.fn((_request: NextRequest, _at: Date) => new Promise<JobResult>((done) => (finish = done)));
  const GET = jobRoute(path, work);
  expect((await GET(new NextRequest(`http://localhost${path}`))).status).toBe(401);

  const turn = new Date(Date.now() - 3 * 60 * 60_000);
  const first = GET(ask(`?turn=${turn.toISOString()}`));
  await vi.waitFor(() => expect(work).toHaveBeenCalled());
  expect(await (await GET(ask())).json()).toEqual({ skipped: "This job is already running." });
  expect(work).toHaveBeenCalledTimes(1);
  // A run late at night is still for the day it was meant for.
  expect(work.mock.calls[0][1]).toEqual(turn);
  finish({ body: { ok: 1 } });
  expect((await first).status).toBe(200);

  const partly = jobRoute(path, async () => ({ body: {}, problem: "2 people were missed" }));
  expect((await partly(ask())).status).toBe(500);
  expect(await lastRun(path)).toMatchObject({ problem: "2 people were missed", runId: null });
  const broken = jobRoute(path, async () => Promise.reject(new Error("no such luck")));
  expect((await broken(ask())).status).toBe(500);
  expect((await lastRun(path))!.problem).toMatch(/^Reference /);
  expect(await startRun(path)).not.toBeNull();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
