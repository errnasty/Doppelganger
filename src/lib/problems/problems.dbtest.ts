import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { VitalsError } from "@/lib/vitals/client";
import { runAction } from "./action";
import { problems } from "./db";
import { failed, report, reportMissing } from "./report";
import { addFromBrowser, addProblem, claimProblem, clearProblems, listProblems, pruneProblems } from "./store";

const [ADA, BOB] = [randomUUID(), randomUUID()];
vi.mock("@/lib/auth", () => ({
  requireUser: async () => ({ user: { id: ADA } }),
  getApiUser: async () => ({ user: { id: ADA } }),
}));

beforeAll(async () => {
  await db.insert(profiles).values([{ id: ADA }, { id: BOB }]);
});
beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  await db.delete(problems).where(inArray(problems.userId, [ADA, BOB]));
});
afterAll(async () => {
  await db.delete(profiles).where(inArray(profiles.id, [ADA, BOB]));
});

/** Rows are written behind the answer. */
const filed = (n: number) =>
  vi.waitFor(async () => {
    const rows = await listProblems(ADA);
    expect(rows).toHaveLength(n);
    return rows;
  });
const codeIn = (text: string) => /Reference (\w+)\.$/.exec(text)?.[1];

it("shows, logs and stores an unexpected failure under one code", async () => {
  const result = await runAction({ place: "Money", doing: "save the rule" }, async () => {
    await db.execute(sql`select ${"ada@example.com"}::text from app.no_such_table`);
  });
  expect(result).toMatchObject({ ok: false, error: expect.stringMatching(/^Couldn't save the rule\. The database is missing an update\./) });
  const code = codeIn(result.ok ? "" : result.error);
  const [row] = await filed(1);
  expect(row).toMatchObject({ code, place: "Money", version: "local" });
  expect(row.detail).toMatch(/no_such_table/);
  expect(row.detail).not.toMatch(/ada@/);
  expect(vi.mocked(console.error).mock.calls[0][0]).toContain(`[${code}] Money: `);
});

it("keeps quiet about what a person can fix", async () => {
  const known = (err: unknown) => (err instanceof RangeError ? err.message : null);
  const run = (work: () => Promise<unknown>) => runAction({ place: "Money", doing: "save", known }, work);
  expect(await run(async () => { throw new RangeError("Too much."); })).toEqual({ ok: false, error: "Too much." });
  expect(await run(async () => z.string().min(1, "Give it a name.").parse(""))).toEqual({ ok: false, error: "Give it a name." });
  expect(await run(async () => { throw new VitalsError("refused", "Garmin said no.", 401); })).toEqual({ ok: false, error: "Garmin said no." });
  expect(await listProblems(ADA)).toEqual([]);
});

it("files a Vitals fault with what was asked", async () => {
  const result = await runAction({ place: "Body", doing: "save the workout" }, async () => {
    throw new VitalsError("unreachable", "Body's server ran into a problem.", 500, "PUT /gym/workouts answered 500");
  });
  expect(result).toMatchObject({ error: expect.stringMatching(/^Couldn't save the workout\. Body's server ran into a problem\. Reference/) });
  expect((await filed(1))[0].detail).toContain("PUT /gym/workouts answered 500");
});

it("keeps one code for the same problem, and the app's own words", async () => {
  const say = () => failed("quiz", new Error("That note has no text"), "Couldn't make the quiz");
  const first = await say();
  expect(first).toMatch(/^That note has no text\. Reference/);
  expect(await say()).toBe(first);
  await filed(1);
});

it("uses the error's own words when nobody gave better ones", async () => {
  report("Home", new VitalsError("unreachable", "Body's server can't be reached right now.", undefined, "GET /stats: ECONNREFUSED"), { userId: ADA });
  expect((await filed(1))[0].message).toBe("Body's server can't be reached right now.");
});

it("a failed page belongs to whoever saw it, once", async () => {
  const code = `${Date.now()}`;
  report("render /body", new Error("boom"), { code, screen: "/body?x=secret" });
  await vi.waitFor(async () => expect(await db.select().from(problems).where(eq(problems.code, code))).toHaveLength(1));
  expect(await claimProblem(ADA, code, "/body")).toMatchObject({ message: "boom." });
  expect(await claimProblem(BOB, code, "/body")).toBeNull();
  // Seeing it again finds the same one.
  expect(await claimProblem(ADA, code, "/body")).toMatchObject({ message: "boom." });
  expect(await listProblems(ADA)).toMatchObject([{ code, screen: "/body" }]);
  expect(await listProblems(BOB)).toEqual([]);
});

it("a page's missing parts are one problem", async () => {
  const [ok, no, too] = await Promise.allSettled([1, Promise.reject(new Error("No tasks")), Promise.reject(new Error("x"))]);
  expect(reportMissing("Study", { cards: ok }, ADA)).toBeNull();
  const code = reportMissing("Study", { cards: ok, tasks: no, quizzes: too }, ADA);
  expect(await filed(1)).toMatchObject([{ code, message: "Couldn't load tasks, quizzes. No tasks." }]);
});

it("a looping browser can't fill the table, and clearing only clears your own", async () => {
  const p = { code: "LOOP22", place: "In the browser", message: "x" };
  for (let i = 0; i < 63; i++) await addFromBrowser(ADA, p);
  expect(await db.$count(problems, eq(problems.userId, ADA))).toBe(60);
  await addProblem(BOB, p);
  await clearProblems(ADA);
  expect(await listProblems(ADA)).toEqual([]);
  expect(await listProblems(BOB)).toHaveLength(1);
});

it("forgets after 30 days", async () => {
  await addProblem(ADA, { code: "OLD222", place: "Body", message: "old" });
  await addProblem(ADA, { code: "NEW222", place: "Body", message: "new" });
  await db.update(problems).set({ at: sql`now() - interval '31 days'` }).where(eq(problems.code, "OLD222"));
  await pruneProblems();
  expect((await listProblems(ADA)).map((p) => p.code)).toEqual(["NEW222"]);
});
