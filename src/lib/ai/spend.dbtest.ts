import { afterAll, beforeEach, expect, it } from "vitest";
import { db } from "@/lib/db";
import { aiSpend } from "@/lib/db/schema";
import { addSpend, loadSpending } from "./spend-store";

beforeEach(() => db.delete(aiSpend));
afterAll(() => db.delete(aiSpend));

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000);

it("adds charges up by day, by use and by question", async () => {
  expect(await loadSpending("Asia/Singapore")).toEqual({ days: [], uses: { ask: 0, brief: 0, other: 0 }, question: null });
  await addSpend("ask", { cost: 0.0003, input: 9000, output: 400 }, 1, ago(0));
  await addSpend("ask", { cost: 0.0001, input: 1000, output: 100 }, 0, ago(0));
  await addSpend("ask", { cost: 0.0004, input: 6000, output: 500 }, 1, ago(0));
  await addSpend("brief", { cost: 0.002, input: 30_000, output: 3000 }, 0, ago(48));
  await addSpend("other", { cost: 5, input: 1, output: 1 }, 0, ago(24 * 40));
  const { days, uses, question } = await loadSpending("Asia/Singapore");
  // The quiet day between counts as a day.
  expect(days.map((d) => d.cost)).toEqual([0.002, 0, expect.closeTo(0.0008)]);
  expect(uses).toEqual({ ask: expect.closeTo(0.0008), brief: 0.002, other: 0 });
  expect(question).toEqual({ cost: expect.closeTo(0.0004), input: 8000, output: 500, count: 2 });
});
