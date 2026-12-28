import { describe, expect, it } from "vitest";
import { Field, looseTail, RAMP, standIn, standIns } from "./field";
import { emptyPicture, globePicture, heartPicture, levelPicture, logoPicture, numberShape, type Picture, routePicture, routeStops, thinkingPicture } from "./pictures";

const ROUTE = "M20 280L20 20L360 20";
const picture = (p: Picture, t: number) => {
  const field = new Field(300, 200);
  const loose = p.draw(field, t);
  const rows = Array.from({ length: field.rows }, (_, j) => Array.from({ length: field.columns }, (_, i) => field.symbol(i, j, t, loose) || " ").join(""));
  return { field, loose, rows };
};
const ALL: Record<string, () => Picture> = {
  logo: () => logoPicture,
  home: () => emptyPicture("home"),
  body: () => emptyPicture("body"),
  mind: () => emptyPicture("mind"),
  money: () => emptyPicture("money"),
  ask: () => emptyPicture("ask"),
  thinking: () => thinkingPicture(() => "ask"),
  route: () => routePicture(routeStops(ROUTE, [])),
  level: () => levelPicture(7),
  heart: () => heartPicture(52, 0.8),
  globe: () => globePicture(0.2, 0.5),
};

describe("pictures", () => {
  it.each(Object.keys(ALL))("%s is there from the first moment, and settles", (name) => {
    const made = ALL[name]();
    // It turns into its shape from other symbols; nothing appears out of nowhere.
    expect(picture(made, 0).rows.join("").trim().length).toBeGreaterThan(20);
    if (made.rests === Infinity) return;
    const end = picture(made, made.rests);
    expect(end.loose).toBeLessThan(0.01);
    // The route marks its start and finish with a letter.
    expect(end.rows.join("").replaceAll(/[ SF]/g, "")).toMatch(new RegExp(`^[${RAMP.replace("-", "\\-")}]+$`));
    expect(picture(made, made.rests).rows).toEqual(end.rows);
  });

  it("draws every level as another number, up to 100", () => {
    const seen = new Set(Array.from({ length: 100 }, (_, i) => picture(levelPicture(i + 1), 5.5).rows.join("\n")));
    expect(seen.size).toBe(100);
    const wide = numberShape(100);
    // Three figures still fit in the picture.
    expect(wide(-1.4, 0, 0)).toBeGreaterThan(0);
  });

  it("shows the tab being read in the logo's inner triangle", () => {
    let tab: "ask" | "body" = "ask";
    const made = thinkingPicture(() => tab);
    expect(picture(made, 1).field.colour).not.toContain("body");
    tab = "body";
    picture(made, 2);
    const later = picture(made, 4).field.colour;
    expect(later).toContain("body");
    expect(later).not.toContain("ask");
  });

  it("fills the globe as far as the goal is", () => {
    const share = (to: number) => {
      const { field } = picture(globePicture(0, to), 5);
      return field.colour.filter((c, q) => c === "money" && field.strength[q] > 0.06).length;
    };
    expect(share(0)).toBeLessThan(share(0.5));
    expect(share(0.5)).toBeLessThan(share(1));
  });
});

describe("routeStops", () => {
  it("spreads stops evenly and follows the heart rate", () => {
    const heart = Array.from({ length: 50 }, (_, i) => ({ at: i / 10, value: 110 + i }));
    const stops = routeStops(ROUTE, heart);
    expect(stops).toHaveLength(220);
    expect(stops[0]).toMatchObject({ x: 20, y: 280, effort: 0 });
    expect(stops.at(-1)).toMatchObject({ x: 360, y: 20, effort: 1 });
    expect(stops[110].effort).toBeCloseTo(0.5, 1);
  });
  it("doesn't join two parts of a route, and does without a heart rate", () => {
    const stops = routeStops("M0 0L100 0M100 300L200 300", []);
    expect(stops.every((s) => s.y === 0 || s.y === 300)).toBe(true);
    expect(stops.every((s) => s.effort === 0.5)).toBe(true);
    expect(routeStops("M5 5", [])).toEqual([]);
  });
});

describe("text", () => {
  it("settles every letter by the end", () => {
    const n = 12;
    const at = (p: number) => Array.from({ length: n }, (_, i) => standIn(i, n, p, p * 1100));
    expect(at(0).every(Boolean)).toBe(true);
    expect(at(0.6).some((s) => s === null)).toBe(true);
    expect(at(1).every((s) => s === null)).toBe(true);
  });
  it("stands in for any amount the same way", () => {
    expect(standIns(5)).toBe(standIns(5));
    expect(standIns(5)).toHaveLength(5);
  });
  it("loosens only the last letters of an answer being written", () => {
    const out = looseTail("You slept less than usual");
    expect(out).toHaveLength(25);
    expect(out.slice(0, 16)).toBe("You slept less t");
    expect(out.slice(16)).toMatch(/^[·:;%?]{3} [·:;%?]{5}$/);
  });
  it.each(["See [the no", "See [this](https://exa", "See https://example.com/pa", "Run `npm ins", "a <b", "It fell [1"])("leaves %s alone", (text) => {
    expect(looseTail(text)).toBe(text);
  });
  it("keeps Markdown and numbers as they are", () => {
    expect(looseTail("- **52**")).toBe("- **52**");
    expect(looseTail("one\n\n## A")).toMatch(/^one\n\n## [·:;%?]$/);
  });
});
