import { expect, it } from "vitest";
import { turns } from "./turns";

it("runs no more than so many at a time, all of them, in order, and goes on after a failure", async () => {
  const inTurn = turns(2);
  let running = 0;
  let most = 0;
  const started: number[] = [];
  const work = (n: number) =>
    inTurn(async () => {
      started.push(n);
      most = Math.max(most, ++running);
      await new Promise((r) => setTimeout(r, 1));
      running--;
      if (n === 1) throw new Error("no");
      return n;
    });
  const done = await Promise.allSettled([0, 1, 2, 3, 4, 5].map(work));
  expect(most).toBe(2);
  expect(started).toEqual([0, 1, 2, 3, 4, 5]);
  expect(done.map((d) => d.status)).toEqual(["fulfilled", "rejected", "fulfilled", "fulfilled", "fulfilled", "fulfilled"]);
});
