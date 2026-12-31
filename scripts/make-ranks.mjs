/**
 * Writes the rank badges as picture files: `node scripts/make-ranks.mjs`.
 *
 * What they look like is in src/modules/home/lib/world/badge-art.ts, which also
 * draws the rank-ups. Each rank has one for small sizes, with a thicker edge, one
 * for large, and its stone. A new drawing needs a new LOOK: the service worker
 * keeps a file for as long as its address is the same.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { badge, EDGE, FRAME, TONES } from "../src/modules/home/lib/world/badge-art.ts";

const LOOK = "medal";
const OUT = new URL(`../public/icons/ranks-${LOOK}/`, import.meta.url).pathname;

const picture = (rank, [outside, between]) => {
  const { ink } = TONES[rank];
  const shapes = badge(rank);
  const pieces = shapes.map(
    (s) => `<path d="${s.edge}" fill="${ink}" stroke="${ink}" stroke-width="${between}"/>${s.surfaces.map((f) => `<path d="${f.d}" fill="${f.fill}"/>`).join("")}`,
  );
  const { from, size } = FRAME;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${from} ${from} ${size} ${size}" width="${size}" height="${size}" stroke-linejoin="round"><path d="${shapes.map((s) => s.edge).join("")}" fill="${ink}" stroke="${ink}" stroke-width="${outside}"/>${pieces.join("")}</svg>\n`;
};
const stone = ({ ink, gem }) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 24" width="20" height="24"><path d="M10 .8L19 12L10 23.2L1 12Z" fill="${ink}"/><path d="M10 3.5V20.5L3.2 12Z" fill="${gem[0]}"/><path d="M10 3.5L16.8 12L10 20.5Z" fill="${gem[2]}"/></svg>\n`;

await mkdir(OUT, { recursive: true });
for (const [rank, tones] of Object.entries(TONES)) {
  await writeFile(`${OUT}${rank}.svg`, picture(rank, EDGE.small));
  await writeFile(`${OUT}${rank}-large.svg`, picture(rank, EDGE.large));
  await writeFile(`${OUT}${rank}-stone.svg`, stone(tones));
}
