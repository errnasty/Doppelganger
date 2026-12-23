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
];

function unreadable(all: Tokens): string[] {
  return TEXT.flatMap(([text, on]) =>
    on.flatMap((surface) => {
      const ratio = contrast(colour(all, text), colour(all, surface));
      return ratio < MIN_CONTRAST ? [`${text} on ${surface}: ${ratio.toFixed(2)}`] : [];
    }),
  );
}

describe.each(PALETTES)("%s", (palette) => {
  describe.each(["light", "dark"] as const)("%s", (mode) => {
    it.each(["outlined", "filled", "raised"])("is readable with %s cards", (surface) => {
      expect(unreadable(tokens(palette, mode, { surface }))).toEqual([]);
      expect(unreadable(tokens(palette, mode, { surface, high: true }))).toEqual([]);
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
