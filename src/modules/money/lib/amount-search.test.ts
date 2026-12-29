import { expect, it } from "vitest";
import { amountIn } from "./amount-search";

it("reads an amount as it is typed, and nothing else as one", () => {
  expect(amountIn("23.60")).toEqual({ from: 23.6, below: expect.closeTo(23.61) });
  expect(amountIn("$1,450")).toEqual({ from: 1450, below: 1451 });
  expect(amountIn("S$23.6")!.below).toBeCloseTo(23.7);
  for (const text of ["", "noodle", "7-Eleven", "12/20", "1,45", "23.605"]) expect(amountIn(text)).toBeNull();
});
