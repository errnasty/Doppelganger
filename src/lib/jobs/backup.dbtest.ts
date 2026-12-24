import { afterAll, beforeEach, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { jobRuns } from "@/lib/db/schema";
import { BACKUP, backupSource } from "./backup";

const clear = () => db.delete(jobRuns).where(eq(jobRuns.name, BACKUP));
const ran = (hoursAgo: number, problem: string | null = null) => {
  const at = new Date(Date.now() - hoursAgo * 60 * 60_000);
  return db.insert(jobRuns).values({ name: BACKUP, turn: new Date(), done: problem === null, succeededAt: at, problem });
};
beforeEach(clear);
afterAll(clear);

it("says whether there is a fresh copy, and what went wrong when there isn't", async () => {
  expect(await backupSource()).toMatchObject({ state: "off", at: null });
  await ran(6 * 24);
  expect(await backupSource()).toMatchObject({ state: "working", says: null });
  await clear();
  // The job itself stopped running, so nothing wrote down a problem.
  await ran(9 * 24);
  expect(await backupSource()).toMatchObject({ state: "problem", says: expect.stringContaining("more than a week") });
  await clear();
  await ran(20, "It failed while saving the copy.");
  expect(await backupSource()).toMatchObject({ state: "problem", says: "It failed while saving the copy." });
});
