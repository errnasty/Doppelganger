import { describe, expect, it } from "vitest";
import { byItem, fuse, likeliest, readable, sort, splitPassages, type Judged } from "./passages";

const p = (itemId: string, score: number, at = 0): Judged => ({ itemId, title: itemId, kind: "user_note", text: `${itemId}${at}`, at, cosine: null, score });
const ids = (list: { itemId: string }[]) => list.map((x) => x.itemId);

describe("fuse", () => {
  it("puts what both searches found above what only one did", () => {
    expect(fuse([["a", "b", "c"], ["d", "c", "b"]]).slice(0, 2).sort()).toEqual(["b", "c"]);
  });
  it("takes an empty list", () => expect(fuse([[], ["a"]])).toEqual(["a"]));
});

describe("sort", () => {
  it("keeps the sure ones, asks about the middle and drops the rest", () => {
    const { sure, unsure } = sort([p("no", 0.2), p("maybe", 0.65), p("yes", 0.8)]);
    expect([ids(sure), ids(unsure)]).toEqual([["yes"], ["maybe"]]);
  });
  it("stops at a cliff after a sure one", () => {
    expect(ids(sort([p("yes", 0.92), p("far", 0.5), p("farther", 0.45)]).unsure)).toEqual([]);
  });
  it("finds nothing when nothing fits", () => {
    expect(sort([p("a", 0.3), p("b", 0.1)])).toEqual({ sure: [], unsure: [] });
  });
});

it("puts an item's passages back in the order they were written, the best item first", () => {
  const items = byItem([p("a", 0.7, 2), p("b", 0.9), p("a", 0.8, 1)]);
  expect(ids(items)).toEqual(["b", "a"]);
  expect(items[1]).toMatchObject({ score: 0.8, text: "a1\n[…]\na2" });
});

it("looks deep into a long text, not only at its start", () => {
  const filler = "The harbour opened late that year and the ferries were full. ".repeat(150);
  const texts = splitPassages(`${filler}\n\nZone two running builds stamina.\n\n${filler}`);
  expect(texts.length).toBeGreaterThan(10);
  const kept = likeliest(texts, "how does running build stamina", 3);
  expect(kept[0].at).toBe(0);
  expect(kept.some((k) => k.text.includes("Zone two running"))).toBe(true);
  expect(kept).toHaveLength(3);
});

it("reads an article's page as text", () => {
  expect(readable('<style>p{}</style><h2>Tides &amp; time</h2><p class="a">The <b>moon</b> pulls.</p><p>2 < 3<img src="x')).toBe("Tides & time\n\nThe moon pulls.\n\n2 < 3");
});
