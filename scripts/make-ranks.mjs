/**
 * Draws the rank badges: `node scripts/make-ranks.mjs`.
 *
 * Feathers laid like a victor's wreath round the triangle of the logo, from flat
 * metal surfaces that are each lit by the way they face. Every rank is one file,
 * and again as its two wings and the middle, so that the wings can open
 * (src/modules/home/components/rank-badge.tsx). A new drawing needs a new LOOK:
 * the service worker keeps a file for as long as its address is the same.
 */
import { mkdir, writeFile } from "node:fs/promises";

const LOOK = "wreath";
const OUT = new URL(`../public/icons/ranks-${LOOK}/`, import.meta.url).pathname;

/** Each metal from its darkest shade to its brightest. */
const METALS = {
  bronze: ["#2a130a", "#5b2f18", "#94552e", "#c98a55", "#f6d2a4"],
  silver: ["#1f242b", "#4a535e", "#838e9a", "#bcc5ce", "#fbfdff"],
  gold: ["#3a2205", "#7c4f0b", "#bf8717", "#eec04a", "#fff3b8"],
  platinum: ["#08292c", "#175358", "#33888b", "#7cc4c0", "#e4fffa"],
  diamond: ["#0d1a4a", "#22388a", "#4568cf", "#8badf5", "#eef6ff"],
  champion: ["#260a3d", "#51207f", "#8a45bf", "#c08bea", "#f9e8ff"],
  ruby: ["#34060c", "#74121f", "#b92c36", "#ea6a62", "#ffd7c8"],
  pearl: ["#4a3d33", "#8d7d6c", "#c9bba7", "#eee5d6", "#ffffff"],
  cyan: ["#06323f", "#0d6d84", "#22b1cb", "#83e6f2", "#f0ffff"],
  amber: ["#4a2300", "#a35a00", "#f0a020", "#ffd673", "#fffbe0"],
  violet: ["#1e0b4e", "#4a24a8", "#7d52ea", "#b79cff", "#f4eeff"],
};
const OUTLINE = "#0c0c10";
const RANKS = [
  { id: "bronze", main: "bronze", trim: "bronze", gem: "amber", feathers: 4, length: 30 },
  { id: "silver", main: "silver", trim: "silver", gem: "cyan", feathers: 5, length: 33 },
  { id: "gold", main: "gold", trim: "gold", gem: "ruby", feathers: 6, length: 36 },
  { id: "platinum", main: "platinum", trim: "silver", gem: "cyan", feathers: 7, length: 39 },
  { id: "diamond", main: "diamond", trim: "silver", gem: "cyan", feathers: 7, length: 42 },
  { id: "champion", main: "champion", trim: "gold", gem: "violet", feathers: 8, length: 44, behind: "gold" },
  { id: "legend", main: "ruby", trim: "gold", gem: "amber", feathers: 8, length: 46, behind: "pearl" },
];

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** A metal's colour at a brightness from 0 to 1. */
const shade = (metal, bright) => {
  const at = Math.max(0, Math.min(0.9999, bright)) * (METALS[metal].length - 1);
  const [a, b] = [rgb(METALS[metal][Math.floor(at)]), rgb(METALS[metal][Math.floor(at) + 1])];
  return `#${a.map((v, i) => Math.round(v + (b[i] - v) * (at % 1)).toString(16).padStart(2, "0")).join("")}`;
};
const LIGHT = ((v) => v.map((x) => x / Math.hypot(...v)))([-0.38, -0.78, 0.62]);
const RAD = Math.PI / 180;
const path = (points) => `M${points.map(([x, y]) => `${+x.toFixed(1)} ${+y.toFixed(1)}`).join("L")}Z`;

class Badge {
  parts = { left: [], right: [], middle: [] };
  /** Whether what is drawn now belongs to the wings, or to the middle. */
  wing = false;

  add(part, points, fill) {
    this.parts[part].push({ d: path(points), fill });
  }
  /** A flat surface through points with heights, lit by the way it faces. */
  face(points, metal, lift = 0, part = "middle") {
    const [a, b, c] = points;
    const [u, v] = [b, c].map((p) => p.map((x, i) => x - a[i]));
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const size = (Math.hypot(...n) || 1) * (n[2] < 0 ? -1 : 1);
    const lit = n.reduce((sum, x, i) => sum + (x / size) * LIGHT[i], 0);
    this.add(part, points, shade(metal, 0.5 + (lit - 0.62) * 0.95 + lift));
  }
  /** The same surface on the left and the right. `x` is counted from the middle. */
  both(points, metal, lift) {
    for (const [side, part] of [[-1, "left"], [1, "right"]]) this.face(points.map(([x, y, z]) => [100 + side * x, y, z]), metal, lift, this.wing ? part : "middle");
  }
  /** A curved feather with a raised spine: it starts at `deg` and turns by `turn` on the way to its tip. */
  feather(x, y, deg, length, width, metal, lift = 0, turn = 0, profile = [0.62, 1, 0.98, 0.72, 0]) {
    const n = profile.length - 1;
    const spine = [];
    let angle = deg * RAD;
    for (let i = 0; i <= n; i++) {
      spine.push([x, y, angle]);
      angle += (turn * RAD) / n;
      x += (Math.cos(angle) * length) / n;
      y += (Math.sin(angle) * length) / n;
    }
    const edge = (i, side) => {
      const [px, py, a] = spine[i];
      const half = (width / 2) * profile[i] * side;
      return [px - Math.sin(a) * half, py + Math.cos(a) * half, 0];
    };
    const ridge = (i) => [spine[i][0], spine[i][1], width * 0.36 * profile[i]];
    for (let i = 0; i < n; i++) {
      this.both([ridge(i), edge(i, -1), edge(i + 1, -1), ridge(i + 1)], metal, lift);
      this.both([edge(i, 1), ridge(i), ridge(i + 1), edge(i + 1, 1)], metal, lift);
    }
  }
  gem(cx, cy, w, h, metal, sides = 4) {
    const outer = Array.from({ length: sides }, (_, i) => -90 * RAD + (i * 2 * Math.PI) / sides).map((a) => [cx + Math.cos(a) * w, cy + Math.sin(a) * h]);
    const inner = outer.map(([x, y]) => [cx + (x - cx) * 0.5, cy + (y - cy) * 0.5]);
    outer.forEach((p, i) => {
      const j = (i + 1) % sides;
      this.face([[...p, 0], [...outer[j], 0], [...inner[j], w * 0.42], [...inner[i], w * 0.42]], metal);
    });
    this.face(inner.map((p) => [...p, 0]), metal, 0.16);
    this.add("middle", [inner[0], inner[1], [cx, cy]], shade(metal, 0.95));
  }
  triangle(cx, cy, r, metal, lift) {
    const corners = [-90, 30, 150].map((a) => [cx + Math.cos(a * RAD) * r, cy + Math.sin(a * RAD) * r, 0]);
    corners.forEach((p, i) => this.face([p, corners[(i + 1) % 3], [cx, cy, r * 0.5]], metal, lift));
  }
  plate(points, inset, height, metal) {
    const [cx, cy] = [0, 1].map((k) => points.reduce((sum, p) => sum + p[k], 0) / points.length);
    const inner = points.map(([x, y]) => [cx + (x - cx) * inset, cy + (y - cy) * inset]);
    points.forEach((p, i) => {
      const j = (i + 1) % points.length;
      this.face([[...p, 0], [...points[j], 0], [...inner[j], height], [...inner[i], height]], metal);
    });
    this.face(inner.map((p) => [...p, 0]), metal);
  }
  svg(names = Object.keys(this.parts), box = "17 11 166 166") {
    const groups = names
      .filter((name) => this.parts[name].length)
      .map((name) => {
        const faces = this.parts[name];
        const outline = `<path d="${faces.map((f) => f.d).join("")}" fill="${OUTLINE}" stroke="${OUTLINE}" stroke-width="5.5"/>`;
        // Its own colour round each surface closes the hairlines between them.
        return `${outline}<g stroke-width=".7">${faces.map((f) => `<path d="${f.d}" fill="${f.fill}" stroke="${f.fill}"/>`).join("")}</g>`;
      });
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" stroke-linejoin="round">${groups.join("")}</svg>\n`;
  }
}

function wreath({ main, trim, gem, feathers, length, behind }, tier) {
  const badge = new Badge();
  const layer = (radius, long, width, metal, lift, shift) => {
    for (let i = 0; i < feathers; i++) {
      const at = 78 - (i + shift) * (128 / feathers);
      badge.feather(Math.cos(at * RAD) * radius, 104 + Math.sin(at * RAD) * radius, at - 58, long * (1 - Math.abs(i / feathers - 0.55) * 0.3), width, metal, (i % 2 ? -0.05 : 0.05) + lift, -30, [0.7, 1, 0.92, 0.6, 0]);
    }
  };
  badge.wing = true;
  if (behind) layer(50, length * 1.12, 17, behind, -0.04, 0.4);
  layer(46, length, 18, main, 0, 0);
  if (tier >= 2) layer(40, length * 0.55, 13, trim, 0.04, 0.3);
  badge.wing = false;
  // The crown.
  if (tier >= 2) badge.feather(0, 64, -90, 26 + tier * 4, 13, trim);
  if (tier >= 4) badge.feather(11, 64, -74, 26 + tier * 2, 11, trim, 0, -8);
  if (tier < 2) badge.triangle(100, 100, 34, main, 0.08);
  else {
    badge.triangle(100, 100, 40, trim, 0.03);
    badge.triangle(100, 101, 26.8, gem, 0.1);
  }
  // Where the wings meet.
  badge.plate([[100, 138], [114, 150], [100, 174], [86, 150]], 0.45, 7, trim);
  if (tier >= 2) badge.gem(100, 152, 6.5, 9, gem);
  return badge;
}

await mkdir(OUT, { recursive: true });
for (const [tier, rank] of RANKS.entries()) {
  const badge = wreath(rank, tier);
  await writeFile(`${OUT}${rank.id}.svg`, badge.svg());
  for (const part of ["left", "right", "middle"]) await writeFile(`${OUT}${rank.id}-${part}.svg`, badge.svg([part]));
  // One for each step inside the rank.
  const stone = new Badge();
  stone.gem(10, 12, 6.5, 8.5, rank.gem);
  await writeFile(`${OUT}${rank.id}-stone.svg`, stone.svg(["middle"], "0 0 20 24"));
}
