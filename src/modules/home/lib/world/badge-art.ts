import type { RankId } from "./ranks";

/**
 * The shapes of the rank badges, for the picture files (scripts/make-ranks.mjs)
 * and for the rank-ups (components/rank-stage.ts). Everything is flat: two tones
 * a surface, and an edge in the badge's own dark.
 *
 * Bronze to Platinum are the logo's triangle on a medal, in a wreath that fills
 * out. After that the medal stays, with the moon, the earth or the sun behind it.
 */

/** The square the badges are drawn in. */
export const FRAME = { from: 8, size: 184 } as const;
/** The middle of the medal. */
const C = { x: 100, y: 104 };

type Tones = {
  main: string;
  deep: string;
  /** Around everything. */
  ink: string;
  metal: readonly [light: string, main: string, deep: string];
  gem: readonly [light: string, main: string, deep: string];
  /** Behind the triangle. */
  field: string;
  /** Only the round ones have a third, lit tone. */
  lit?: string;
};
export const TONES: Record<RankId, Tones> = {
  bronze: { main: "#c08a5c", deep: "#966340", ink: "#54341f", metal: ["#dcab80", "#c08a5c", "#966340"], gem: ["#dcab80", "#c08a5c", "#966340"], field: "#3a2618" },
  silver: { main: "#b4bdc6", deep: "#87919c", ink: "#474f58", metal: ["#dde2e7", "#b9c2ca", "#8c96a1"], gem: ["#dde2e7", "#bcc5cd", "#8c96a1"], field: "#2b3138" },
  gold: { main: "#d9ac48", deep: "#ab8030", ink: "#5c4315", metal: ["#ecca7c", "#dcb253", "#ab8030"], gem: ["#dd8075", "#c25e55", "#8f403b"], field: "#3f2f12" },
  platinum: { main: "#5eaba5", deep: "#3f807c", ink: "#1f4b49", metal: ["#d0d9dc", "#b4c0c5", "#86959c"], gem: ["#a3ded7", "#6bbdb5", "#3f8d86"], field: "#163634" },
  moon: { main: "#ccd3e4", deep: "#98a2c0", ink: "#333c69", metal: ["#e6eaf4", "#c3cbdf", "#8b95b5"], gem: ["#dbe2f7", "#a9b7e2", "#7383bd"], field: "#20284f", lit: "#e3e7f1" },
  earth: { main: "#4e90d6", deep: "#2f66a6", ink: "#173a5f", metal: ["#ecca7c", "#dcb253", "#ab8030"], gem: ["#a9e0a2", "#6cb96f", "#3f8a50"], field: "#15345a", lit: "#79b4ec" },
  sun: { main: "#f3b63f", deep: "#dd8a2c", ink: "#6d3112", metal: ["#ffe59a", "#f3bd4c", "#c98328"], gem: ["#fff0b8", "#f9c74e", "#e08a2c"], field: "#71300f", lit: "#ffdc78" },
};
const LAND = ["#7cc27e", "#4c9659"] as const;
const FIRE = ["#ee7f3a", "#c94f2b"] as const;

type Pair = readonly [light: string, dark: string];
type Point = readonly [x: number, y: number];
type Surface = { d: string; fill: string };
/** One piece: its outline, and what is painted inside it. */
export type Shape = { edge: string; surfaces: Surface[] };

const RAD = Math.PI / 180;
const short = (v: number) => Number(v.toFixed(1));
const poly = (points: readonly Point[]) => `M${points.map(([x, y]) => `${short(x)} ${short(y)}`).join("L")}Z`;
const disc = (r: number, x = C.x, y = C.y) => {
  const R = short(r);
  return `M${short(x - r)} ${short(y)}a${R} ${R} 0 1 0 ${short(2 * r)} 0a${R} ${R} 0 1 0 ${short(-2 * r)} 0Z`;
};

/* ── The wreath ── */

/** How many leaves a side, how long and how wide. */
const WREATHS = { bronze: [4, 33, 15], silver: [5, 35, 15], gold: [5, 39, 16], platinum: [6, 41, 16] } as const;

function leaf(angle: number, long: number, wide: number, side: 1 | -1, { main, deep }: Tones): Shape {
  const [x, y] = [Math.cos(angle * RAD) * 47, C.y + 2 + Math.sin(angle * RAD) * 47];
  const [cos, sin] = [Math.cos((angle - 66) * RAD), Math.sin((angle - 66) * RAD)];
  const at = (u: number, v: number) => `${short(C.x + side * (x + cos * u - sin * v))} ${short(y + sin * u + cos * v)}`;
  const foot = at(0, 0);
  const lower = `Q${at(long * 0.5, wide - 5)} ${foot}Z`;
  const edge = `M${foot}Q${at(long * 0.38, -wide - 5)} ${at(long, 0)}${lower}`;
  return { edge, surfaces: [{ d: edge, fill: main }, { d: `M${foot}Q${at(long * 0.45, -3.5)} ${at(long, 0)}${lower}`, fill: deep }] };
}

function wreath(rank: keyof typeof WREATHS): Shape[] {
  const [many, long, wide] = WREATHS[rank];
  const tones = TONES[rank];
  const out = ([-1, 1] as const).flatMap((side) =>
    // The top leaf first, so that each lies over the one above it.
    Array.from({ length: many }, (_, k) => many - 1 - k).map((i) => leaf(74 - i * (138 / many), long * (1 - Math.abs(i / many - 0.45) * 0.28), wide, side, tones)),
  );
  const spike = { gold: 24, platinum: 28, bronze: 0, silver: 0 }[rank];
  if (spike) out.push(ridged([92.5, 58], [100, 58 - spike], [107.5, 58], [100, 64], tones.metal));
  return out;
}

/** Four corners with a ridge down the middle: a spike, or a stone. */
const ridged = (left: Point, top: Point, right: Point, foot: Point, [light, main, deep]: Tones["metal"], bright = false): Shape => ({
  edge: poly([left, top, right, foot]),
  surfaces: [
    { d: poly([left, top, foot]), fill: bright ? light : main },
    { d: poly([top, right, foot]), fill: deep },
  ],
});

/* ── The medal ── */

function medal(rank: RankId, size: number): Shape[] {
  const { metal, gem, field } = TONES[rank];
  const y = C.y + 3;
  // The logo's triangle: three slopes round a gem.
  const corners = (r: number, down = 0): [Point, Point, Point] => [
    [100, y - r + down],
    [100 + r * 0.95, y + r * 0.6 + down],
    [100 - r * 0.95, y + r * 0.6 + down],
  ];
  const [a, b, c] = corners(30);
  const [A, B, D] = corners(16.8, 0.5);
  const middle: Point = [100, y + 0.5];
  const [wide, high] = [13 + size * 0.5, 16 + size * 0.5];
  return [
    { edge: disc(41), surfaces: [{ d: disc(41), fill: metal[1] }, { d: disc(35), fill: field }] },
    {
      edge: poly([a, b, c]),
      surfaces: [
        { d: poly([a, A, D, c]), fill: metal[0] },
        { d: poly([a, b, B, A]), fill: metal[1] },
        { d: poly([c, D, B, b]), fill: metal[2] },
        { d: poly([A, middle, D]), fill: gem[0] },
        { d: poly([A, B, middle]), fill: gem[1] },
        { d: poly([D, middle, B]), fill: gem[2] },
      ],
    },
    ridged([100 - wide, 156], [100, 156 - high], [100 + wide, 156], [100, 156 + high], metal, true),
  ];
}

/* ── The moon ── */

const crater = (x: number, y: number, r: number): Surface[] => [
  { d: disc(r, x, y), fill: TONES.moon.deep },
  { d: disc(r * 0.74, x + r * 0.2, y + r * 0.2), fill: TONES.moon.metal[1] },
];

function crescent(): Shape {
  const r = 76;
  const upper = `130 ${short(C.y - Math.sqrt(r * r - 900))}`;
  const lower = `158 ${short(C.y + Math.sqrt(r * r - 58 * 58))}`;
  const edge = `M${upper}A${r} ${r} 0 1 0 ${lower}A62 62 0 1 1 ${upper}Z`;
  const shade = `M${100 - r} ${C.y}A${r} ${r} 0 0 0 ${lower}A96 96 0 0 1 ${100 - r} ${C.y}Z`;
  const { main, deep } = TONES.moon;
  return {
    edge,
    surfaces: [{ d: edge, fill: main }, { d: shade, fill: deep }, ...crater(42, 66, 6), ...crater(31, 96, 4.5), ...crater(40, 128, 6.5), ...crater(62, 48, 4), ...crater(66, 160, 5)],
  };
}

function star(x: number, y: number, r: number): Shape {
  const points = Array.from({ length: 8 }, (_, i): Point => {
    const far = i % 2 ? r * 0.34 : r;
    return [x + Math.sin(i * 45 * RAD) * far, y - Math.cos(i * 45 * RAD) * far];
  });
  const [light, main] = TONES.moon.metal;
  return { edge: poly(points), surfaces: [{ d: poly(points), fill: main }, { d: poly([...points.slice(4), points[0]]), fill: light }] };
}

/* ── The earth ── */

/** The earth in the badge, and the way the moon goes round it. */
export const GLOBE = { ...C, r: 68 } as const;
const ORBIT = { x: 88, y: 34, tilt: -24 * RAD, width: 6 } as const;
/** Where the moon comes to rest. Degrees from the right, clockwise; the far side is 180 to 360. */
export const MOON_RESTS = 328;

/** The part of a round body that is lit, from the upper left. */
function lit(r: number, x: number, y: number, far: number): string {
  const [dx, dy] = [-r * far * 0.75, -r * far * 0.66];
  const d = Math.hypot(dx, dy);
  const h = Math.sqrt(r * r - (d / 2) ** 2);
  const [mx, my] = [x + dx / 2, y + dy / 2];
  const [ux, uy] = [(-dy / d) * h, (dx / d) * h];
  const [p, q] = [`${short(mx + ux)} ${short(my + uy)}`, `${short(mx - ux)} ${short(my - uy)}`];
  const R = short(r);
  return `M${p}A${R} ${R} 0 0 1 ${q}A${R} ${R} 0 0 1 ${p}Z`;
}
const ball = (rank: "moon" | "earth", r: number, x: number, y: number): Shape => {
  const { main, deep, lit: light } = TONES[rank];
  return { edge: disc(r, x, y), surfaces: [{ d: disc(r, x, y), fill: deep }, { d: lit(r, x, y, 0.34), fill: main }, { d: lit(r * 0.8, x - r * 0.08, y - r * 0.08, 0.5), fill: light! }] };
};

/** Land as it is seen from in front, counted from the middle in shares of the radius. */
export const LANDS: readonly (readonly Point[])[] = [
  [[-0.62, -0.66], [-0.3, -0.86], [-0.02, -0.8], [-0.12, -0.6], [-0.36, -0.52], [-0.4, -0.3], [-0.62, -0.18], [-0.86, -0.34]],
  [[-0.82, 0.02], [-0.56, 0], [-0.5, 0.26], [-0.62, 0.62], [-0.72, 0.56], [-0.88, 0.28]],
  [[0.3, -0.84], [0.62, -0.68], [0.86, -0.4], [0.74, -0.16], [0.54, -0.3], [0.38, -0.5], [0.2, -0.62]],
  [[0.64, 0.04], [0.92, 0], [0.84, 0.38], [0.62, 0.6], [0.5, 0.42]],
];
/** The same land after the earth has turned, and more of it on the far side. */
function landsAfter(turn: number): (readonly Point[])[] {
  if (!turn) return [...LANDS];
  return [1, -1].flatMap((side) =>
    LANDS.flatMap((land) => {
      let seen = false;
      const points = land.map(([x, y]): Point => {
        const z = side * Math.sqrt(Math.max(0, 1 - x * x - y * y));
        const [X, Y] = [side * x * Math.cos(turn) + z * Math.sin(turn), side * y];
        if (z * Math.cos(turn) - side * x * Math.sin(turn) > 0) {
          seen = true;
          return [X, Y];
        }
        // Round the back: it goes along the rim instead.
        const out = Math.hypot(X, Y) || 1;
        return [X / out, Y / out];
      });
      return seen ? [points] : [];
    }),
  );
}
const landOn = (land: readonly Point[]): Surface[] => {
  const points = land.map(([x, y]): Point => [GLOBE.x + x * GLOBE.r, GLOBE.y + y * GLOBE.r]);
  const middle: Point = [points.reduce((n, p) => n + p[0], 0) / points.length, points.reduce((n, p) => n + p[1], 0) / points.length];
  const shaded = points.flatMap((p, i) => {
    const next = points[(i + 1) % points.length];
    return (p[0] + next[0]) / 2 > middle[0] || (p[1] + next[1]) / 2 > middle[1] + 2 ? [{ d: poly([p, next, middle]), fill: LAND[1] }] : [];
  });
  return [{ d: poly(points), fill: LAND[0] }, ...shaded];
};
/** The earth, turned by so many radians. */
export function globe(turn = 0): Shape {
  const sea = ball("earth", GLOBE.r, GLOBE.x, GLOBE.y);
  return { ...sea, surfaces: [...sea.surfaces, ...landsAfter(turn).flatMap(landOn)] };
}

export function onOrbit(degrees: number, out = 0): Point {
  const [x, y] = [Math.cos(degrees * RAD) * (ORBIT.x + out), Math.sin(degrees * RAD) * (ORBIT.y + out)];
  return [C.x + x * Math.cos(ORBIT.tilt) - y * Math.sin(ORBIT.tilt), C.y + x * Math.sin(ORBIT.tilt) + y * Math.cos(ORBIT.tilt)];
}
/** A piece of the ring, from one angle to another. */
export function orbit(from: number, to: number): Shape {
  const steps = Math.max(2, Math.ceil(Math.abs(to - from) / 4.5));
  const side = (out: number) => Array.from({ length: steps + 1 }, (_, i) => onOrbit(from + ((to - from) * i) / steps, out));
  const [outer, middle, inner] = [side(ORBIT.width / 2), side(0), side(-ORBIT.width / 2)];
  const [, main, deep] = TONES.earth.metal;
  const all = [...outer, ...inner.reverse()];
  return { edge: poly(all), surfaces: [{ d: poly(all), fill: main }, { d: poly([...outer, ...middle.reverse()]), fill: deep }] };
}
/** The small moon going round it. */
export function satellite(degrees = MOON_RESTS): Shape {
  const [x, y] = onOrbit(degrees);
  const r = 13;
  const moon = ball("moon", r, x, y);
  return { ...moon, surfaces: [...moon.surfaces, ...crater(x - 0.3 * r, y - 0.3 * r, 0.24 * r), ...crater(x + 0.4 * r, y + 0.2 * r, 0.22 * r)] };
}
export const earthMedal = () => medal("earth", 5);

/* ── The sun ── */

function flame(angle: number, long: number, wide: number, [light, dark]: Pair, side: 1 | -1): Shape {
  const a = angle * RAD;
  const at = (u: number, v: number) => `${short(C.x + side * (Math.sin(a) * (34 + u) + Math.cos(a) * v))} ${short(C.y - Math.cos(a) * (34 + u) + Math.sin(a) * v)}`;
  const back = `Q${at(long * 0.9, wide * 1.3)} ${at(long * 0.6, wide * 0.95)}Q${at(long * 0.3, wide * 1.3)} ${at(0, wide)}Z`;
  const edge = `M${at(0, -wide)}Q${at(long * 0.3, -wide * 1.5)} ${at(long * 0.62, wide * -0.15)}Q${at(long * 0.82, wide * 0.5)} ${at(long, wide * 0.1)}${back}`;
  return { edge, surfaces: [{ d: edge, fill: light }, { d: `M${at(0, wide)}L${at(0, 0)}Q${at(long * 0.4, wide * 0.2)} ${at(long, wide * 0.1)}${back}`, fill: dark }] };
}

function flames(): Shape[] {
  const { main, deep, lit: light } = TONES.sun;
  const both = (angle: number, ...rest: [number, number, Pair]) => ([-1, 1] as const).map((side) => flame(angle, ...rest, side));
  return [
    ...[15, 45, 75, 105, 135, 165].flatMap((a) => both(a, 50, 10, FIRE)),
    ...[30, 60, 90, 120, 150].flatMap((a) => both(a, 38, 8, [main, deep])),
    // The one that stands straight up.
    { edge: poly([[98.9, 70], [89, 64.4], [100, 14], [111, 64.4], [101.1, 70]]), surfaces: [{ d: poly([[98.9, 70], [89, 64.4], [100, 14], [100, 70]]), fill: light! }, { d: poly([[100, 70], [100, 14], [111, 64.4], [101.1, 70]]), fill: deep }] },
  ];
}

/** Every piece of a badge, from the back to the front. */
export function badge(rank: RankId): Shape[] {
  switch (rank) {
    case "moon":
      return [crescent(), star(160, 58, 13), star(176, 92, 8), star(142, 34, 7), ...medal(rank, 4)];
    case "earth":
      return [orbit(180, 360), globe(), orbit(0, 180), ...earthMedal(), satellite()];
    case "sun":
      return [...flames(), ...medal(rank, 6)];
    default:
      return [...wreath(rank), ...medal(rank, ["bronze", "silver", "gold", "platinum"].indexOf(rank))];
  }
}

/** How thick the edge is, around the whole and between its pieces. Small badges need more of it. */
export const EDGE = { large: [6, 2.6], small: [8, 3.4] } as const;
