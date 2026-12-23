/**
 * Draws the app icons from the logo: `node scripts/make-icons.mjs`.
 *
 * Each comes twice, white for the light theme and black for the dark one (see
 * src/components/theme-icons.tsx). A new drawing needs new file names: phones
 * and the service worker keep an icon for as long as its address is the same.
 */
import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";

const OUT = new URL("../public/icons/", import.meta.url).pathname;
const THEMES = {
  light: { ground: "#ffffff", line: "#0a0a0a", inner: "#a66e17" },
  dark: { ground: "#000000", line: "#e9e7e2", inner: "#dba657" },
};

// The same drawing as src/components/shell/brand-mark.tsx.
const mark = (c) =>
  `<path d="M50 13L91 84H9Z" fill="none" stroke="${c.line}" stroke-width="7"/>` +
  `<path d="M50 41L68 71L35 66Z" fill="${c.inner}" stroke="${c.inner}" stroke-width="8"/>`;
// Heavier, for a browser tab, where the lines above are less than a pixel wide.
const small = (c) =>
  `<path d="M50 11L93 86H7Z" fill="none" stroke="${c.line}" stroke-width="10"/>` +
  `<path d="M50 45L66 70L38 67Z" fill="${c.inner}" stroke="${c.inner}" stroke-width="8"/>`;

/** Square to the edge where a phone cuts the shape itself, otherwise with round corners. */
const tile = (c, draw, scale, radius) => {
  const at = 50 - 50 * scale;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">` +
    `<rect width="100" height="100" rx="${radius}" fill="${c.ground}"/>` +
    `<g transform="translate(${at} ${at + 0.5}) scale(${scale})" stroke-linejoin="round">${draw(c)}</g></svg>`
  );
};

await mkdir(OUT, { recursive: true });
for (const [theme, c] of Object.entries(THEMES)) {
  const png = (svg, size, name) =>
    sharp(Buffer.from(svg), { density: 72 * (size / 100) * 2 }).resize(size, size).png().toFile(`${OUT}${name}-${theme}.png`);
  const tab = tile(c, small, 0.84, 22);
  await writeFile(`${OUT}tab-${theme}.svg`, tab + "\n");
  await Promise.all([
    png(tab, 32, "tab-32"),
    // Android cuts icons to a circle 80% as wide; the triangle's corners stay inside it.
    png(tile(c, mark, 0.74, 0), 180, "touch-180"),
    png(tile(c, mark, 0.66, 0), 512, "maskable-512"),
    png(tile(c, mark, 0.74, 22), 192, "app-192"),
    png(tile(c, mark, 0.74, 22), 512, "app-512"),
  ]);
}
