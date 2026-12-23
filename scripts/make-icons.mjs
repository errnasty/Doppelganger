/**
 * Draws the app icons from the logo: `node scripts/make-icons.mjs`.
 *
 * Each comes twice, white for the light theme and black for the dark one (see
 * src/components/theme-icons.tsx). A new drawing needs a new LOOK, which is part
 * of the file names: phones and the service worker keep an icon for as long as
 * its address is the same. Update layout.tsx, both manifests and sw.js with it.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";
import { BASE, FADE, GLOWS, INNER, OUTER } from "../src/components/shell/brand-shape.ts";

const LOOK = "mix";
const OUT = new URL("../public/icons/", import.meta.url).pathname;
const css = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
/** A logo colour from globals.css, where the light one comes first and the dark one second. */
const logo = (tab, nth) => `hsl(${[...css.matchAll(new RegExp(`--logo-${tab}: ([^;]+);`, "g"))][nth][1].split(" ").join(", ")})`;
const THEMES = {
  light: { ground: "#ffffff", line: "#0a0a0a", colour: (tab) => logo(tab, 0) },
  dark: { ground: "#000000", line: "#e9e7e2", colour: (tab) => logo(tab, 1) },
};

/** The drawing in brand-mark.tsx. A thicker line for a browser tab, where a thin one is less than a pixel wide. */
const mark = (c, line) =>
  `<defs>${GLOWS.map(
    ({ tab, cx, cy, r }) =>
      `<radialGradient id="${tab}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${r}">` +
      FADE.map((f) => `<stop offset="${f.offset}" stop-color="${c.colour(tab)}" stop-opacity="${f.opacity}"/>`).join("") +
      `</radialGradient>`,
  ).join("")}</defs>` +
  `<path d="${OUTER}" fill="none" stroke="${c.line}" stroke-width="${line}"/>` +
  `<path d="${INNER}" fill="${c.colour(BASE)}"/>` +
  GLOWS.map(({ tab }) => `<path d="${INNER}" fill="url(#${tab})"/>`).join("");

/** Square to the edge where a phone cuts the shape itself, otherwise with round corners. */
const tile = (c, line, scale, radius) => {
  const at = 50 - 50 * scale;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">` +
    `<rect width="100" height="100" rx="${radius}" fill="${c.ground}"/>` +
    `<g transform="translate(${at} ${at + 0.5}) scale(${scale})" stroke-linejoin="round">${mark(c, line)}</g></svg>`
  );
};

await mkdir(OUT, { recursive: true });
for (const [theme, c] of Object.entries(THEMES)) {
  const png = (svg, size, name) =>
    sharp(Buffer.from(svg), { density: 72 * (size / 100) * 2 }).resize(size, size).png().toFile(`${OUT}${name}-${LOOK}-${theme}.png`);
  const tab = tile(c, 8, 0.88, 22);
  await writeFile(`${OUT}tab-${LOOK}-${theme}.svg`, tab + "\n");
  await Promise.all([
    png(tab, 32, "tab-32"),
    // Android cuts icons to a circle 80% as wide; the triangle's corners stay inside it.
    png(tile(c, 6, 0.74, 0), 180, "touch-180"),
    png(tile(c, 6, 0.66, 0), 512, "maskable-512"),
    png(tile(c, 6, 0.74, 22), 192, "app-192"),
    png(tile(c, 6, 0.74, 22), 512, "app-512"),
  ]);
}
