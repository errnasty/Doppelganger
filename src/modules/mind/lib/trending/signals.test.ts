import { expect, it } from "vitest";
import { firstOfEach } from "./signals";

it("writes a story two desks carry once, as the first had it", () => {
  const rows: [string, number][] = [["a", 1], ["b", 2], ["a", 3], ["c", 4]];
  expect(firstOfEach(rows, ([url]) => url)).toEqual([["a", 1], ["b", 2], ["c", 4]]);
});
