import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ACTIVE_USER_KEY, RECORD_KEY } from "@/lib/preferences/keys";
import { type Colour, Field, looseTail, RAMP, standIn, standIns } from "./field";
import { areaPicture, bestPicture, connectPicture, emptyPicture, fillPicture, globePicture, heartPicture, levelPicture, logoPicture, numberShape, patchPicture, type Picture, pourPicture, pullPicture, radarPicture, routePicture, routeStops, thinkingPicture, weekPicture } from "./pictures";

const ROUTE = "M20 280L20 20L360 20";
const TRIANGLE = [
  { colour: "strength", x: 0.5, y: 0.1 },
  { colour: "stamina", x: 0.9, y: 0.8 },
  { colour: "knowledge", x: 0.1, y: 0.8 },
] as const satisfies { colour: Colour; x: number; y: number }[];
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
  area: () => areaPicture([0.2, 0.9, 0.5]),
  patch: () => patchPicture,
  radar: () => radarPicture(TRIANGLE, { x: 0.5, y: 0.5 }),
  opening: () => radarPicture(TRIANGLE, { x: 0.5, y: 0.5 }, true),
  week: () => weekPicture([{ colour: "body", share: 1 }, { colour: "mind", share: 0.3 }]),
  best: () => bestPicture("60", "62.5"),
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

describe("symbols in something exact", () => {
  it("keeps under the line of a chart", () => {
    const { field } = picture(areaPicture([0, 1]), 5);
    for (let j = 0; j < field.rows; j++)
      for (let i = 0; i < field.columns; i++)
        if (field.strength[j * field.columns + i] > 0) expect(1 - (j + 0.5) / field.rows).toBeLessThan((i + 0.5) / field.columns + 1e-6);
  });
  it("leaves nothing in a bar once it has filled", () => {
    expect(picture(fillPicture, 0.3).rows.join("").trim()).not.toBe("");
    expect(picture(fillPicture, fillPicture.rests).rows.join("").trim()).toBe("");
  });
  it("colours each corner of the triangle as its own stat, and nothing far outside", () => {
    const { field } = picture(radarPicture(TRIANGLE, { x: 0.5, y: 0.5 }), 3);
    const at = (x: number, y: number) => Math.floor(y * field.rows) * field.columns + Math.floor(x * field.columns);
    expect([at(0.5, 0.25), at(0.8, 0.75), at(0.2, 0.75)].map((q) => field.colour[q])).toEqual(["strength", "stamina", "knowledge"]);
    expect(field.strength[at(0.05, 0.1)]).toBeLessThan(0.05);
  });
  it("gathers as far as a page is pulled, and leaves the colours to the logo itself", () => {
    expect(picture(pullPicture, 0.2).rows).not.toEqual(picture(pullPicture, 1).rows);
    expect(picture(pullPicture, 1).field.colour.some((c) => c.startsWith("logo-"))).toBe(false);
  });
});

describe("symbols that say something happened", () => {
  const count = (field: Field, colour: Colour) => field.colour.filter((c, q) => c === colour && field.strength[q] > 0.1).length;
  it("opens as the logo and becomes the three stats", () => {
    const made = radarPicture(TRIANGLE, { x: 0.5, y: 0.5 }, true);
    const start = picture(made, 0).field;
    expect(count(start, "ink")).toBeGreaterThan(20);
    expect(count(start, "logo-mind")).toBeGreaterThan(3);
    const end = picture(made, made.rests);
    expect(end.rows).toEqual(picture(radarPicture(TRIANGLE, { x: 0.5, y: 0.5 }), made.rests).rows);
  });
  it("runs hours into the chart and leaves nothing behind", () => {
    const made = pourPicture([{ colour: "stamina", share: 0.8 }, { colour: "accent", share: 0.2 }], { x: 0.5, y: 0.57 });
    const during = picture(made, 0.8).field;
    expect(count(during, "stamina")).toBeGreaterThan(count(during, "accent"));
    expect(picture(made, made.rests).rows.join("").trim()).toBe("");
  });
  it("draws the week's streams as wide as their share", () => {
    const { field } = picture(weekPicture([{ colour: "body", share: 1 }, { colour: "mind", share: 0.2 }]), 3);
    expect(count(field, "body")).toBeGreaterThan(count(field, "mind") * 1.5);
    expect(count(field, "mind")).toBeGreaterThan(10);
  });
  it("keeps a connection moving until it's made, and then rests on a tick", () => {
    let done = false;
    const made = connectPicture(() => done);
    expect(made.rests).toBe(Infinity);
    expect(count(picture(made, 5).field, "ink")).toBeGreaterThan(10);
    done = true;
    picture(made, 6);
    expect(made.rests).toBeCloseTo(6.6);
    const end = picture(made, made.rests);
    expect(count(end.field, "ink")).toBe(0);
    expect(count(end.field, "accent")).toBeGreaterThan(8);
    expect(end.loose).toBeLessThan(0.01);
  });
  it("shows the tick at once to someone who wants no motion", () => {
    let done = false;
    const made = connectPicture(() => done);
    picture(made, made.still!);
    done = true;
    const end = picture(made, made.still!).field;
    expect(count(end, "ink")).toBe(0);
    expect(count(end, "accent")).toBeGreaterThan(8);
  });
  it("turns the lift to beat into the new one", () => {
    const made = bestPicture("60", "62.5");
    expect(count(picture(made, 0).field, "accent")).toBe(0);
    expect(count(picture(made, 2.4).field, "quiet")).toBe(0);
  });
});

describe("the offline page", () => {
  // It can't load anything of the app's, so what it copies has to stay the same.
  const page = readFileSync("public/offline.html", "utf8");
  it("reads the settings where the app keeps them", () => {
    expect(page).toContain(`"${ACTIVE_USER_KEY}"`);
    expect(page).toContain(`"${RECORD_KEY}"`);
  });
  it("has the logo's colours, light and dark", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    for (const tab of ["body", "mind", "money", "ask"]) {
      const [light, dark] = [...css.matchAll(new RegExp(`--logo-${tab}: ([^;]+);`, "g"))].map((m) => m[1]);
      expect([...page.matchAll(new RegExp(`--${tab}: ([^;]+);`, "g"))].map((m) => m[1])).toEqual([light, dark]);
    }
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
