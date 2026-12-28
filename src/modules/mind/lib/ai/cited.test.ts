import { expect, it } from "vitest";
import { citedNumbers, onlyCited } from "./cited";

it("reads every way of citing", () => {
  expect([...citedNumbers("Tides turn [1]. The moon [2][3], and more [5, 6] or [8-10].")]).toEqual([1, 2, 3, 5, 6, 8, 9, 10]);
});
it("leaves out numbers inside code", () => {
  expect([...citedNumbers("Use `list[1]` or\n```\na[2] = 3\n```\nas shown [4].")]).toEqual([4]);
});
it("shows no sources for an answer that cites none", () => {
  const sources = [{ n: 1, title: "Linux" }, { n: 2, title: "IoT" }];
  expect(onlyCited("Keep the easy runs easy.", sources)).toEqual([]);
  expect(onlyCited("As your notes say [2].", sources)).toEqual([sources[1]]);
});
