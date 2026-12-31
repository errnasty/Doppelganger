import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { accentFor, contrast, hslToRgb, luminance, MIN_CONTRAST } from "./color";
import { ACCENTS } from "./options";
import { PALETTES } from "./schema";

type Tokens = Record<string, string>;
type Rule = { selectors: string[]; tokens: Tokens };

/** Every rule that sets tokens, in order. */
function rules(file: string): Rule[] {
  const css = readFileSync(`src/app/${file}`, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
    selectors: selector.split(",").map((s) => s.trim().replace(/\s+/g, " ")),
    tokens: Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*([^;]+)/g)].map(([, k, v]) => [k, v.trim()])),
  }));
}

const palettes = rules("globals.css");
const settings = rules("preferences.css");

/** The tokens <html> ends up with. */
function tokens(palette: string, mode: "light" | "dark", more: { surface?: string; high?: boolean; accent?: string } = {}): Tokens {
  const all: Tokens = {};
  const take = (from: Rule[], ...wanted: string[]) => {
    for (const r of from) if (r.selectors.some((s) => wanted.includes(s))) Object.assign(all, r.tokens);
  };
  take(palettes, ":root", `[data-palette="${palette}"]`);
  if (mode === "dark") take(palettes, ".dark", `.dark[data-palette="${palette}"]`);
  const set = (attribute: string) => {
    take(settings, `:root${attribute}`);
    if (mode === "dark") take(settings, `:root.dark${attribute}`);
  };
  if (more.surface) set(`[data-surface="${more.surface}"]`);
  if (more.high) set('[data-contrast="high"]');
  if (more.accent) {
    const { light, dark } = accentFor(more.accent);
    Object.assign(all, { "--accent-light": light, "--accent-dark": dark });
    set('[data-accent="custom"]');
  }
  return all;
}

function colour(all: Tokens, name: string): [number, number, number] {
  const value = all[name];
  const alias = value?.match(/^var\((--[\w-]+)\)$/);
  if (alias) return colour(all, alias[1]);
  const parts = value?.match(/^([\d.]+) ([\d.]+)% ([\d.]+)%$/);
  if (!parts) throw new Error(`${name} is ${value}`);
  return hslToRgb([+parts[1], +parts[2], +parts[3]]);
}

const PAGES = ["--background", "--card", "--popover"];
/** What is written, and what it's written on. */
const TEXT: [string, string[]][] = [
  ["--foreground", [...PAGES, "--muted", "--accent", "--secondary"]],
  ["--muted-foreground", [...PAGES, "--muted", "--accent"]],
  ["--brand", PAGES],
  ["--brand-foreground", ["--brand"]],
  ["--primary-foreground", ["--primary"]],
  ["--destructive", PAGES],
  ["--destructive-foreground", ["--destructive"]],
  ["--success", PAGES],
  ["--warning", PAGES],
  ["--info", PAGES],
  // A short message has the page's colours the other way round.
  ["--background", ["--foreground"]],
  ["--notice-success", ["--foreground"]],
  ["--notice-warning", ["--foreground"]],
  ["--notice-destructive", ["--foreground"]],
  // The tabs' colours take the accent's place, so they're held to the same.
  ["--tab-body", PAGES],
  ["--tab-mind", PAGES],
  ["--tab-money", PAGES],
  ["--tab-ask", PAGES],
  ["--brand-foreground", ["--tab-body", "--tab-mind", "--tab-money", "--tab-ask"]],
];
/** What may colour a tinted card or an icon in one, and the quietest text there (preferences.css). */
const TINTS = ["--tab-body", "--tab-mind", "--tab-money", "--tab-ask", "--brand"];
const QUIET_TEXT = 0.72;
/** How much of a tab's colour is in the heading of a part of Home, and in its icon. */
const mixed = (what: string) =>
  Number(readFileSync("src/app/preferences.css", "utf8").match(new RegExp(`\\.home-section-${what} \\{ color: color-mix\\(in srgb, hsl\\(var\\(--brand\\)\\) (\\d+)%`))![1]) / 100;
const [HEADING, ICON] = [mixed("title"), mixed("icon")];
/** A drawing needs less than text does. */
const MIN_DRAWN = 3;

type Rgb = [number, number, number];
const over = (top: Rgb, alpha: number, under: Rgb) => top.map((c, i) => c * alpha + under[i] * (1 - alpha)) as Rgb;

function unreadable(all: Tokens): string[] {
  return TEXT.flatMap(([text, on]) =>
    on.flatMap((surface) => {
      const ratio = contrast(colour(all, text), colour(all, surface));
      return ratio < MIN_CONTRAST ? [`${text} on ${surface}: ${ratio.toFixed(2)}`] : [];
    }),
  );
}

/** Everything on a card or an icon's circle in a pale shade of a colour, and Stamina's own colour. */
function faint(all: Tokens): string[] {
  const page = colour(all, "--background");
  const tint = Number(all["--tint"]);
  const low = (what: string, ratio: number, least: number) => (ratio < least ? [`${what}: ${ratio.toFixed(2)}`] : []);
  return [
    ...TINTS.flatMap((name) => {
      const card = over(colour(all, name), tint, page);
      const circle = over(colour(all, name), tint * 1.35, page);
      return [
        ...low(`quiet text on ${name}`, contrast(over(colour(all, "--foreground"), QUIET_TEXT, card), card), MIN_CONTRAST),
        ...low(`${name} on its circle`, contrast(colour(all, name), circle), MIN_DRAWN),
        ...low(`a heading near ${name}`, contrast(over(colour(all, name), HEADING, colour(all, "--foreground")), page), MIN_CONTRAST),
        ...low(`a softened ${name} on its circle`, contrast(over(colour(all, name), ICON, colour(all, "--muted-foreground")), circle), MIN_DRAWN),
      ];
    }),
    // The line of a budget that is nearly used up.
    ...PAGES.flatMap((surface) => low(`--star on ${surface}`, contrast(colour(all, "--star"), colour(all, surface)), MIN_DRAWN)),
    ...PAGES.flatMap((surface) => low(`--stamina on ${surface}`, contrast(colour(all, "--stamina"), colour(all, surface)), MIN_DRAWN)),
  ];
}

describe.each(PALETTES)("%s", (palette) => {
  describe.each(["light", "dark"] as const)("%s", (mode) => {
    it.each(["outlined", "filled", "raised"])("is readable with %s cards", (surface) => {
      expect(unreadable(tokens(palette, mode, { surface }))).toEqual([]);
      expect(unreadable(tokens(palette, mode, { surface, high: true }))).toEqual([]);
    });

    it("has pale cards and icons that can be read", () => {
      expect(faint(tokens(palette, mode))).toEqual([]);
      expect(faint(tokens(palette, mode, { surface: "filled", high: true }))).toEqual([]);
    });

    it("is readable with an accent of one's own", () => {
      for (const accent of [...ACCENTS.map((a) => a.hex), "#ffff00", "#ffffff", "#000000", "#00ff00", "#808080"]) {
        expect(unreadable(tokens(palette, mode, { accent, surface: "filled" })), accent).toEqual([]);
      }
    });
  });
});

it("moves a colour no further than it has to", () => {
  // Already dark enough for a light page.
  expect(accentFor("#7c2d12").light).toBe("15 75% 28%");
  expect(luminance(hslToRgb([60, 100, 50]))).toBeGreaterThan(0.9);
});
