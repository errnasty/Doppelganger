import { blend, CELL, clamp, type Colour, ease, type Field, hump, lerp, noise, type Paint, reached, scatter, type Shape } from "./field";

/**
 * The pictures. Each draws itself into a field for a moment `t`, in seconds
 * since it began, and gives back how loose its symbols are. After `rests`
 * seconds it's finished and stays as it is; only Ask's goes on until it's done.
 */
export type Picture = { rests: number; still?: number; draw: (field: Field, t: number) => number };

const { sin, abs, hypot, max, min, exp } = Math;

const line = (x: number, y: number, a: number, b: number, c: number, d: number) => {
  const [u, v] = [c - a, d - b];
  const t = clamp(((x - a) * u + (y - b) * v) / (u * u + v * v || 1));
  return hypot(x - a - t * u, y - b - t * v);
};
const triangle = (x: number, y: number, r: number) => max(abs(x) * 0.866 + y * 0.5, -y) - r;
const outline: Shape = (x, y) => abs(triangle(x, y + 0.17, 0.5)) - 0.055;
const inner: Shape = (x, y) => triangle(x, y + 0.17, 0.19) - 0.05;

/** Where every picture starts: a loose ball of symbols. */
const ball: Shape = (x, y, t) => hypot(x, y) - 0.34 - 0.05 * sin(5 * x + t * 1.6) * sin(5 * y - t * 1.3);
const logo: Shape = (x, y, t) => min(outline(x, y, t), inner(x, y, t));
const dumbbell: Shape = (x, y) => {
  const [a, b] = [abs(x), abs(y)];
  return min(max(a - 1.08, b - 0.09), max(abs(a - 0.6) - 0.1, b - 0.56), max(abs(a - 0.85) - 0.09, b - 0.38));
};
const book: Shape = (x, y) => {
  const a = abs(x);
  return max(abs(a - 0.5) - 0.46, abs(y - 0.1 * sin(clamp(a / 0.95) * Math.PI)) - 0.55);
};
const coin: Shape = (x, y) => hypot(x, y) - 0.8;
const bubble: Shape = (x, y) =>
  min(
    hypot(max(abs(x) - 0.7, 0), max(abs(y - 0.14) - 0.3, 0)) - 0.2,
    line(x, y, -0.34, -0.3, -0.48, -0.74) - 0.13 * clamp((y + 0.86) / 0.5),
  );
const heart: Shape = (x, y) => {
  // The dip at the top is deeper than a drawn heart's, or it would be lost between two rows.
  const [a, u, v] = [abs(x), 0.41, 0.78];
  const k = clamp((a * u + (y + 0.6) * v) / (u * u + v * v));
  return hypot(a - k * u, y + 0.6 - k * v) - lerp(0.07, 0.43, k ** 0.8);
};
const globe: Shape = (x, y) => hypot(x, y) - 0.86;
const dollar = (x: number, y: number) =>
  min(
    y > 0 ? (x > 0.1 && y < 0.2 ? 9 : abs(hypot(x, y - 0.2) - 0.2)) : x < -0.1 && y > -0.2 ? 9 : abs(hypot(x, y + 0.2) - 0.2),
    abs(x) < 0.05 && abs(y) < 0.56 ? 0 : 9,
  );

/** The logo's inner triangle: each tab strongest in its own corner, dissolving into the others. */
function logoColour(x: number, y: number): Colour {
  const near: [Colour, number][] = [
    ["logo-body", 2 * exp(-(x * x + (y - 0.32) ** 2) / 0.05)],
    ["logo-mind", 2 * exp(-((x + 0.33) ** 2 + (y + 0.3) ** 2) / 0.06)],
    ["logo-money", 2 * exp(-((x - 0.33) ** 2 + (y + 0.3) ** 2) / 0.06)],
    ["logo-ask", 0.3],
  ];
  let left = scatter(Math.round(x * 26), Math.round(y * 26)) * near.reduce((sum, [, k]) => sum + k, 0);
  for (const [colour, k] of near) if ((left -= k) <= 0) return colour;
  return "logo-ask";
}
const logoPaint: Paint = (x, y, d) => {
  const inside = triangle(x, y + 0.17, 0.36) < 0;
  return [inside || d > 0.02 ? logoColour(x, y) : "ink", inside ? 1 : 1.25];
};

/** The first and last pages before signing in: a loose ball settles into the logo. */
export const logoPicture: Picture = {
  rests: 6,
  draw(field, t) {
    const loose = 1 - ease((t - 1.2) / 1.9);
    field.clear(1.04);
    field.soft(
      blend(ball, logo, ease((t - 0.6) / 1.7)),
      (x, y, d, i, j) => {
        const [colour, m] = logoPaint(x, y, d, i, j);
        return [reached(y, (t - 1.5) / 2, i, j) ? colour : "quiet", m];
      },
      t,
      loose,
    );
    return loose;
  },
};

const EMPTY: Record<"home" | "body" | "mind" | "money" | "ask", { shape: Shape; paint: Paint; scale: number }> = {
  home: { shape: logo, paint: logoPaint, scale: 1.02 },
  body: { shape: dumbbell, paint: (x) => ["body", abs(x) < 0.5 ? 0.55 : 1.05], scale: 0.9 },
  mind: {
    shape: book,
    paint: (x, y, d) => ["mind", d > -0.09 ? 1.1 : abs((((y + 2) * 5) % 1) - 0.5) < 0.22 && abs(abs(x) - 0.5) < 0.32 ? 0.8 : 0.3],
    scale: 0.9,
  },
  money: { shape: coin, paint: (x, y, d) => ["money", d > -0.13 ? 1.1 : dollar(x / 1.15, y / 1.15) < 0.075 ? 1.2 : 0.3], scale: 0.98 },
  ask: {
    shape: bubble,
    paint: (x, y, d) => ["ask", [-0.4, 0, 0.4].some((a) => hypot(x - a, y - 0.14) < 0.11) ? 1.25 : d > -0.1 ? 1.05 : 0.3],
    scale: 0.94,
  },
};
export type EmptyArt = keyof typeof EMPTY;

/** What belongs on a screen that has nothing in it yet. */
export function emptyPicture(art: EmptyArt): Picture {
  const { shape, paint, scale } = EMPTY[art];
  return {
    rests: 5,
    draw(field, t) {
      const [k, loose] = [ease((t - 0.2) / 1.4), 1 - ease((t - 0.6) / 1.4)];
      field.clear(scale);
      field.soft(
        blend(ball, shape, k),
        (x, y, d, i, j) => {
          const [colour, m] = paint(x, y, d, i, j);
          return [reached(y, (t - 0.3) / 1.3, i, j) ? colour : "quiet", lerp(0.8, m, k)];
        },
        t,
        loose,
      );
      return loose;
    },
  };
}

/**
 * Ask at work: the logo loading. A stronger stretch runs around the outer
 * triangle, and the inner one is in the colour of what's being read. `reading`
 * can change while it runs, and the new colour then comes in from the top.
 */
export function thinkingPicture(reading: (t: number) => Colour): Picture {
  let [now, before]: Colour[] = [reading(0), reading(0)];
  let since = -9;
  return {
    rests: Infinity,
    still: 0.6,
    draw(field, t) {
      const next = reading(t);
      if (next !== now) [before, now, since] = [now, next, t];
      const start = 1 - ease(t / 0.9);
      const [turn, breath] = [(t * 0.42) % 1, 0.5 + 0.5 * sin(t * 2.6)];
      field.clear(1.02, 0.03);
      field.each((x, y, i, j) => {
        const [o, q] = [outline(x, y, t), inner(x, y, t)];
        if (min(o, q) > 0.5) return null;
        const n = noise(x * 3.2 + t * 0.22 + 9, y * 3.6 - t * 0.16 + 9);
        const behind = 1 - ((Math.atan2(x, y + 0.17) / (2 * Math.PI) + 2.5 - turn) % 1);
        const run = exp(-(1 - behind) / 0.3) + exp(-behind / 0.05);
        const around = (o < 0 ? 1 : 0.5 * exp(-((o / 0.1) ** 2))) * (0.24 + 0.72 * run + 0.1 * n);
        const within = q < 0 ? 0.5 + 0.3 * n + 0.25 * breath : exp(-((q / (0.1 + 0.05 * breath)) ** 2)) * (0.3 + 0.3 * n);
        const colour = clamp((0.45 - y) / 0.95) + 0.3 * (scatter(i, j) - 0.5) < ((t - since) / 1.1) * 1.2 ? now : before;
        return around > within ? ["ink", around] : [colour, within];
      });
      return 0.1 + 0.8 * start;
    },
  };
}

/* ── A route ─────────────────────────────────────────────────────────────── */

export type RouteStop = { x: number; y: number; effort: number };

/**
 * A route as evenly spread stops, from the path the server draws in a 380 by
 * 300 box. `heart` is the heart rate against how far along it was. How hard a
 * stop was compares it with the rest of the same activity.
 */
export function routeStops(path: string, heart: { at: number; value: number }[], count = 220): RouteStop[] {
  const parts = path
    .split(/(?=M)/i)
    .map((part) => part.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [])
    .map((n) => Array.from({ length: n.length >> 1 }, (_, i) => [n[2 * i], n[2 * i + 1]] as const));
  const legs = parts.flatMap((p) => p.slice(1).map((to, i) => ({ from: p[i], to, long: hypot(to[0] - p[i][0], to[1] - p[i][1]) })));
  const total = legs.reduce((sum, l) => sum + l.long, 0);
  if (!total) return [];
  const values = heart.map((p) => p.value).sort((a, b) => a - b);
  const [low, high] = [values[Math.floor(values.length * 0.05)], values[Math.floor(values.length * 0.95)]];
  const far = heart.at(-1)?.at ?? 0;
  const stops: RouteStop[] = [];
  let [leg, done, beat] = [0, 0, 0];
  for (let s = 0; s < count; s++) {
    const along = s / (count - 1);
    while (leg < legs.length - 1 && done + legs[leg].long < along * total) done += legs[leg++].long;
    const { from, to, long } = legs[leg];
    const k = clamp((along * total - done) / (long || 1));
    while (beat < heart.length - 1 && heart[beat].at < along * far) beat++;
    stops.push({
      x: lerp(from[0], to[0], k),
      y: lerp(from[1], to[1], k),
      effort: high > low ? clamp((heart[beat].value - low) / (high - low)) : 0.5,
    });
  }
  return stops;
}

/** Fills in from start to finish, denser where the heart worked harder. */
export function routePicture(stops: RouteStop[]): Picture {
  const LONG = 3.4;
  let made: { field: Field; near: Uint16Array; far: Float32Array; ends: [number, number][] } | null = null;
  return {
    rests: LONG + 1.2,
    draw(field, t) {
      // Which stop each cell belongs to never changes, so it's worked out once.
      if (made?.field !== field) {
        const [near, far] = [new Uint16Array(field.columns * field.rows), new Float32Array(field.columns * field.rows)];
        const [xs, ys] = [stops.map((s) => s.x), stops.map((s) => s.y)];
        const [left, right, top, bottom] = [min(...xs), max(...xs), min(...ys), max(...ys)];
        // As big as fits, with room for the edge to thin out. A short walk isn't blown up to nothing but noise.
        const scale = min((field.width - 48) / (right - left || 1), (field.height - 48) / (bottom - top || 1), 2);
        const [midX, midY] = [(left + right) / 2, (top + bottom) / 2];
        field.clear(2 / min(field.width, field.height));
        field.each((x, y, i, j) => {
          let [best, k] = [Infinity, 0];
          stops.forEach((s, a) => {
            const d = ((s.x - midX) * scale - x) ** 2 + ((midY - s.y) * scale - y) ** 2;
            if (d < best) [best, k] = [d, a];
          });
          near[j * field.columns + i] = k;
          far[j * field.columns + i] = Math.sqrt(best);
          return null;
        });
        const cell = (s: RouteStop | undefined): [number, number][] =>
          s
            ? [[
                Math.round((field.width / 2 + (s.x - midX) * scale) / CELL.width - 0.5),
                Math.round((field.height / 2 + (s.y - midY) * scale) / CELL.height - 0.5),
              ]]
            : [];
        made = { field, near, far, ends: [...cell(stops[0]), ...cell(stops.at(-1))] };
      }
      const { near, far, ends } = made;
      const head = ease(t / LONG) * stops.length;
      const going = head < stops.length - 1 ? 1 : max(0, 1 - (t - LONG) * 1.2);
      field.clear();
      field.each((x, y, i, j) => {
        const q = j * field.columns + i;
        const [k, d] = [near[q], far[q]];
        if (d > 40) return null;
        if (k > head) return ["quiet", 0.3 * exp(-((d / 5) ** 2))];
        const { effort } = stops[k];
        const n = noise(x * 4 + t * 0.25 + 9, y * 4 + 9);
        const track = (0.42 + 0.55 * effort + 0.1 * n) * exp(-((d / (6.5 + 4.5 * effort)) ** 2));
        const spark = going * 0.7 * exp(-(head - k) / 7) * exp(-((d / 16) ** 2)) * (0.4 + 0.8 * scatter(i + Math.floor(t * 8), j));
        return ["accent", max(track, spark)];
      });
      // A lap ends where it began, and then the start says enough.
      const [start, finish] = ends;
      if (finish && hypot(finish[0] - start[0], (finish[1] - start[1]) * 1.6) > 3 && going < 1) field.mark(...finish, "F");
      if (start) field.mark(...start, "S");
      return 0.5 * going;
    },
  };
}

/* ── A level ─────────────────────────────────────────────────────────────── */

type Stroke = [number, number][];
const arc = (cx: number, cy: number, rx: number, ry: number, from: number, to: number): Stroke =>
  Array.from({ length: 13 }, (_, i) => {
    const a = ((from + ((to - from) * i) / 12) * Math.PI) / 180;
    return [cx + rx * Math.cos(a), cy + ry * sin(a)];
  });
/** The figures as pen strokes, from -0.4 to 0.4 across and -0.7 to 0.7 up. */
const FIGURES: Stroke[][] = [
  [arc(0, 0, 0.4, 0.7, 0, 360)],
  [[[-0.24, 0.42], [0.08, 0.7], [0.08, -0.7]]],
  [[...arc(0, 0.32, 0.38, 0.38, 165, -35), [-0.4, -0.7], [0.42, -0.7]]],
  [arc(-0.02, 0.35, 0.36, 0.35, 150, -90), arc(-0.02, -0.33, 0.4, 0.37, 90, -150)],
  [[[0.18, -0.7], [0.18, 0.7], [-0.44, -0.28], [0.46, -0.28]]],
  [[[0.36, 0.7], [-0.3, 0.7], [-0.36, 0.08], ...arc(-0.02, -0.24, 0.42, 0.46, 125, -150)]],
  [arc(0, -0.3, 0.4, 0.4, 0, 360), [[0.3, 0.7], [-0.06, 0.5], [-0.3, 0.14], [-0.4, -0.3]]],
  [[[-0.42, 0.7], [0.44, 0.7], [-0.1, -0.7]]],
  [arc(0, 0.36, 0.33, 0.34, 0, 360), arc(0, -0.33, 0.4, 0.37, 0, 360)],
  [arc(0, 0.3, 0.4, 0.4, 0, 360), [[-0.3, -0.7], [0.06, -0.5], [0.3, -0.14], [0.4, 0.3]]],
];

const POINT: Stroke[] = [[[0, -0.68], [0, -0.67]]];
const wideOf = (figure: string) => (figure === "." ? 0.85 : 1.14);

/** Figures side by side as a shape, "62.5" for one, and how wide they are at full size. */
function written(text: string): { wide: number; shape: (size: number) => Shape } {
  let wide = 0;
  const legs = [...text].flatMap((f) => {
    const left = wide + wideOf(f) / 2;
    wide += wideOf(f);
    return (f === "." ? POINT : FIGURES[Number(f)]).flatMap((s) => s.slice(1).map(([x, y], k) => [s[k][0] + left, s[k][1], x + left, y] as const));
  });
  return {
    wide,
    shape: (size) => (x, y) => {
      let best = Infinity;
      for (const [a, b, c, d] of legs) best = min(best, line(x / size + wide / 2, y / size, a, b, c, d));
      return (best - 0.13) * size;
    },
  };
}

/** A whole number as a shape, made to fit whether it has one figure or three. */
export function numberShape(n: number): Shape {
  const text = String(Math.max(0, Math.round(n)));
  return written(text).shape([1, 1, 0.92, 0.66][text.length] ?? 0.5);
}

/** How far every cell is from a shape. That never changes, so it's worked out once. */
function distances(field: Field, scale: number, shape: Shape): Float32Array {
  const far = new Float32Array(field.columns * field.rows);
  field.clear(scale);
  field.each((x, y, i, j) => {
    far[j * field.columns + i] = shape(x, y, 0);
    return null;
  });
  return far;
}

/** A best lift: the figure to beat turns into the new one, from left to right. */
export function bestPicture(from: string, to: string): Picture {
  const [before, after] = [written(from), written(to)];
  let made: { field: Field; was: Float32Array; is: Float32Array } | null = null;
  return {
    rests: 2.4,
    draw(field, t) {
      if (made?.field !== field) {
        // As large as fits, both at the same size.
        const size = min(1.12, (1.86 * field.width) / min(field.width, field.height) / max(before.wide, after.wide));
        made = { field, was: distances(field, 1, before.shape(size)), is: distances(field, 1, after.shape(size)) };
      }
      const { was, is } = made;
      const [k, loose] = [ease((t - 0.45) / 1.1), 0.9 * hump(t, 1, 0.42) * (1 - ease((t - 1.6) / 0.7))];
      field.clear();
      across(field, (u, _v, i, j) => {
        const q = j * field.columns + i;
        const mine = ease(k * 1.7 - u * 0.7);
        const d = lerp(was[q], is[q], mine);
        const colour = scatter(i, j) < mine ? "accent" : "quiet";
        if (d < 0) return [colour, 0.72 + 0.26 * noise(i * 0.4, j * 0.5)];
        return d > 0.4 ? null : [colour, 0.42 * exp(-((d / (0.09 + 0.16 * loose)) ** 2))];
      });
      return loose;
    },
  };
}

/** The old level comes loose and settles as the new one, with one faint ripple. */
export function levelPicture(level: number): Picture {
  const [before, after] = [numberShape(level - 1), numberShape(level)];
  let made: { field: Field; was: Float32Array; is: Float32Array } | null = null;
  return {
    rests: 5.5,
    draw(field, t) {
      const at = (i: number, j: number) => j * field.columns + i;
      const SCALE = 0.94;
      if (made?.field !== field) made = { field, was: distances(field, SCALE, before), is: distances(field, SCALE, after) };
      const { was, is } = made;
      const [k, loose] = [ease((t - 0.7) / 1.4), hump(t, 1.4, 0.7)];
      field.clear(SCALE);
      field.each((x, y, i, j) => {
        const d = lerp(was[at(i, j)], is[at(i, j)], k);
        if (d > 0.5 + 0.3 * loose) return null;
        const n = noise(x * 3.2 + t * 0.22 + 9, y * 3.6 - t * 0.16 + 9);
        if (d < 0) return ["accent", clamp(0.63 + 0.44 * n) * (1 - 0.35 * loose * scatter(i, j + 3))];
        return ["accent", (0.5 + 0.25 * loose) * exp(-((d / (0.13 + 0.2 * loose)) ** 2)) * (0.35 + 0.8 * n)];
      });
      const r = (t - 1.7) * 0.62;
      if (r > 0 && r < 1.5) field.each((x, y, i, j) => ["accent", 0.42 * hump(hypot(x, y), r, 0.1) * (1 - r / 1.5) * (0.4 + scatter(i, j))]);
      return loose;
    },
  };
}

/* ── Charts and small pieces ─────────────────────────────────────────────── */

/** Goes over every cell with how far along and how far up it is, from 0 to 1, whatever the box's shape. */
const across = (field: Field, at: (u: number, v: number, i: number, j: number) => [Colour, number] | null) =>
  field.each((_x, _y, i, j) => at((i + 0.5) / field.columns, 1 - (j + 0.5) / field.rows, i, j));

/** The shading under a line, from the line's height at even steps along it. Densest just below the line. */
export function areaPicture(heights: number[]): Picture {
  return {
    rests: 1.9,
    draw(field, t) {
      field.clear();
      across(field, (u, v, i, j) => {
        const at = u * (heights.length - 1);
        const k = min(heights.length - 2, Math.floor(at));
        const top = heights.length > 1 ? lerp(heights[k], heights[k + 1], at - k) : (heights[0] ?? 0);
        // Not over the line itself.
        if (v > top - 0.4 / field.rows) return null;
        const deep = clamp((top - v) / max(top, 0.25));
        const there = 0.4 + 0.6 * ease((t - u * 0.6) / 0.7);
        return ["given", (0.62 * (1 - 0.95 * deep) ** 1.4 + 0.14 * noise(i * 0.4, j * 0.5) + 0.05) * there];
      });
      return 1 - ease((t - 0.2) / 1.4);
    },
  };
}

/**
 * Symbols cut into a solid bar while it fills, in the colour of what's behind
 * it. They melt from the left, and what stays is the plain bar.
 */
export const fillPicture: Picture = {
  rests: 2.1,
  draw(field, t) {
    field.clear();
    across(field, (u, _v, i, j) => ["given", (0.55 + 0.4 * noise(i * 0.5, j * 0.7)) * (1 - ease((t - 0.85 - u * 0.6) / 0.5))]);
    return 0.72;
  },
};

/** A soft patch in the bottom right corner of a card. */
export const patchPicture: Picture = {
  rests: 4,
  draw(field, t) {
    field.clear();
    across(field, (u, v, i, j) => {
      const n = noise(i * 0.31 - t * 0.4, j * 0.62 + t * 0.2);
      return ["accent", clamp(u * 0.75 + (1 - v) * 0.5 - 0.42) * (0.35 + 0.95 * n + 0.12 * scatter(i, j)) * 0.8 * ease(t / 0.8 + 0.35)];
    });
    return 0.8 * (1 - ease(t / 2.6));
  },
};

/** The filling of Home's chart: three corners in a 0 to 1 box from the top left, each colouring its part. `opens` as the logo, which turns into it. */
export function radarPicture(corners: { colour: Colour; x: number; y: number }[], middle: { x: number; y: number }, opens = false): Picture {
  return {
    rests: 2.6,
    draw(field, t) {
      const [w, h] = [field.width, field.height];
      const points = corners.map((c) => [c.x * w, c.y * h] as const);
      const [cx, cy] = [middle.x * w, middle.y * h];
      // How much of the logo has become the stats.
      const k = opens ? ease((t - 0.25) / 0.8) : 1;
      const size = min(w, h) * 0.38;
      field.clear();
      across(field, (u, v, i, j) => {
        const [x, y] = [u * w, (1 - v) * h];
        // Clockwise, so outside is to the left of a side.
        let d = max(...points.map(([ax, ay], n) => {
          const [bx, by] = points[(n + 1) % points.length];
          return ((x - ax) * (by - ay) - (y - ay) * (bx - ax)) / (hypot(bx - ax, by - ay) || 1);
        }));
        const [a, b] = [(x - cx) / size, (cy - y) / size];
        if (k < 1) {
          const around = -outline(a, b, t) * size;
          if (around > 0) return ["ink", (0.7 + 0.3 * clamp(around / 6)) * (1 - ease(k * 1.5))];
          d = lerp(inner(a, b, t) * size, d, k);
          if (d < 4 && scatter(i, j + 9) > k) return [logoColour(a, b), d < 0 ? 0.9 : 0.4 * exp(-((d / 6) ** 2))];
        }
        const strength = d < 0 ? 0.5 + 0.36 * noise(x / 12 + t * 0.25, y / 12) + 0.16 * clamp(-d / 12) : 0.4 * exp(-((d / 6) ** 2));
        let [best, colour] = [-Infinity, corners[0].colour];
        corners.forEach((c, n) => {
          const turn = Math.atan2(points[n][1] - cy, points[n][0] - cx);
          const near = (x - cx) * Math.cos(turn) + (y - cy) * sin(turn) + 7 * (scatter(i, j + n) - 0.5);
          if (near > best) [best, colour] = [near, c.colour];
        });
        return [colour, strength * (opens ? 1 : 0.25 + 0.75 * ease(t / 0.7))];
      });
      return opens ? (0.15 + 0.65 * sin(k * Math.PI)) * (1 - ease((t - 1) / 1.2)) : 1 - ease((t - 0.3) / 1.9);
    },
  };
}

/**
 * Loose symbols gathering towards the logo as a page is pulled down, which the
 * logo itself then takes over from. `t` isn't time here: it's how far, up to 1.
 */
export const pullPicture: Picture = {
  rests: Infinity,
  still: 1,
  draw(field, t) {
    const [k, loose] = [ease(t), 1 - 0.85 * ease(t)];
    field.clear(1.12);
    field.soft(
      blend(ball, logo, k),
      (x, y, d, i, j) => {
        const [colour, m] = logoPaint(x, y, d, i, j);
        return [colour === "ink" ? "ink" : "quiet", m];
      },
      t,
      loose,
    );
    return loose;
  },
};

/* ── Streams ─────────────────────────────────────────────────────────────── */

type Spot = [x: number, y: number];

/**
 * A stream of symbols between two spots, given as shares of the box from its
 * top left. `go` is how far along it has come and `gone` how much of its tail
 * has followed, both from 0 to 1. `wide` is half its width at each end, in pixels.
 */
function stream(field: Field, t: number, { from, to, wide, colour, seed }: { from: Spot; to: Spot; wide: Spot; colour: Colour; seed: number }, go: number, gone = 0) {
  if (go <= 0 || gone >= 1) return;
  const { width: w, height: h } = field;
  const [ax, ay, bx, by] = [from[0] * w, from[1] * h, to[0] * w, to[1] * h];
  const flat = abs(bx - ax) >= abs(by - ay);
  across(field, (u, v) => {
    const [x, y] = [u * w, (1 - v) * h];
    const along = flat ? (x - ax) / (bx - ax) : (y - ay) / (by - ay);
    if (along < gone || along > min(1, go * 1.12)) return null;
    const d = (flat ? y - lerp(ay, by, ease(along)) : x - lerp(ax, bx, ease(along))) / lerp(wide[0], wide[1], along);
    if (abs(d) > 2) return null;
    const run = noise((flat ? x : y) * 0.055 - Math.sign(flat ? bx - ax : by - ay) * t * 2.6, seed * 9 + (flat ? y : x) * 0.03);
    return [colour, exp(-d * d) * (0.48 + 0.62 * run) * ease((go * 1.12 - along) * 7 + 0.1) * ease((along - gone) * 7 + (gone ? 0 : 1))];
  });
}

/** The logo at a spot, `size` pixels from its middle to about its tip. */
function smallLogo(field: Field, [cx, cy]: Spot, size: number) {
  across(field, (u, v) => {
    const [x, y] = [(u * field.width - cx) / size, (cy - (1 - v) * field.height) / size];
    if (abs(x) > 1.1 || abs(y) > 1.1) return null;
    const d = logo(x, y, 0) * size;
    if (d > 4) return null;
    const colour = inner(x, y, 0) < outline(x, y, 0) ? logoColour(x, y) : "ink";
    return [colour, d < 0 ? 0.95 : 0.8 - d / 7];
  });
}

export type Flow = { colour: Colour; share: number };

/** Up to three streams into the middle of Home's chart, between its axes. The more time, the wider. */
export function pourPicture(flows: Flow[], middle: { x: number; y: number }): Picture {
  const doors: Spot[] = [[0.02, 0.24], [0.98, 0.24], [0.5, 1]];
  return {
    rests: 1.9,
    draw(field, t) {
      field.clear();
      flows.slice(0, doors.length).forEach(({ colour, share }, n) => {
        const late = t - n * 0.12;
        stream(field, t, { from: doors[n], to: [middle.x, middle.y], wide: [4 + 7 * share, 4], colour, seed: n + 2 }, ease(late / 0.75), ease((late - 0.75) / 0.8));
      });
      return 0.25;
    },
  };
}

/** A week: one stream for each kind of time, as wide as its share, running into the logo. */
export function weekPicture(flows: Flow[]): Picture {
  return {
    rests: 2.6,
    draw(field, t) {
      const { width: w, height: h } = field;
      const size = min(h * 0.46, w * 0.2);
      const cx = w - size * 0.98;
      const row = h / flows.length;
      field.clear();
      flows.forEach(({ colour, share }, n) => {
        const to: Spot = [(cx - size * 0.35) / w, 0.5 + ((n - (flows.length - 1) / 2) * size * 0.42) / h];
        const wide = 2.5 + (min(row, 48) * 0.36 - 2.5) * share;
        stream(field, t, { from: [0, (n + 0.5) / flows.length], to, wide: [wide, 2.5 + wide * 0.4], colour, seed: n + 5 }, ease((t - n * 0.15) / 1.2 + 0.12));
      });
      smallLogo(field, [cx, h * 0.5], size);
      return 1 - ease((t - 0.3) / 1.9);
    },
  };
}

/** A service being connected: a stream into the logo, which becomes a tick once it's `done`. */
export function connectPicture(done: () => boolean): Picture {
  const TICK = 0.6;
  let since = Infinity;
  let now = 0;
  const pen: [Spot, Spot][] = [[[-0.62, 0], [-0.18, -0.46]], [[-0.18, -0.46], [0.66, 0.52]]];
  return {
    get rests() {
      return since === Infinity ? Infinity : since + TICK;
    },
    get still() {
      if (done() && since === Infinity) since = now;
      return since === Infinity ? 1.2 : since + TICK;
    },
    draw(field, t) {
      now = t;
      if (done() && since === Infinity) since = t;
      const k = ease((t - since) / (TICK * 0.75));
      const { width: w, height: h } = field;
      const size = min(h * 0.48, w * 0.2);
      const [cx, cy] = [w - size * 1.05, h * 0.5];
      field.clear();
      if (k < 1) stream(field, t, { from: [0, 0.5], to: [(cx - size * 0.45) / w, 0.5], wide: [min(15, h * 0.17), 6], colour: "accent", seed: 3 }, ease(t / 0.8 + 0.1), k);
      if (k < 0.5) smallLogo(field, [cx, cy], size * (1 - 0.25 * k));
      if (k > 0.3)
        across(field, (u, v) => {
          const [x, y] = [(u * w - cx) / size, (cy - (1 - v) * h) / size];
          const d = min(...pen.map(([a, b]) => line(x, y, ...a, ...b))) - 0.13;
          return d > 0.12 ? null : ["accent", (d < 0 ? 0.95 : 0.3) * k];
        });
      return 0.75 * sin(k * Math.PI);
    },
  };
}

/* ── Body and Money ──────────────────────────────────────────────────────── */

/** A heart beating at `rate` a minute, for some beats. The more rested, from 0 to 1, the stronger. */
export function heartPicture(rate: number, rested: number): Picture {
  const pace = rate / 60;
  const BEATS = 8;
  return {
    // It stops between two beats, not in the middle of one.
    rests: (Math.ceil(1.8 * pace) + BEATS) / pace,
    draw(field, t) {
      const q = (t * pace) % 1;
      const beat = hump(q, 0.14, 0.07) + 0.5 * hump(q, 0.36, 0.07);
      const [size, loose] = [1 + 0.045 * beat, 1 - ease((t - 0.8) / 1.5)];
      const force = lerp(0.55, 1.05, clamp(rested));
      field.clear(0.98, 0.02);
      field.soft(
        blend(ball, (x, y, s) => heart(x / size, y / size, s) * size, ease(t / 1.7)),
        (x, y, d, i, j) => [reached(y, (t - 1) / 1.5, i, j) ? "body" : "quiet", ((d < 0 ? 0.66 + 0.42 * clamp(-d / 0.4) : 1) + 0.16 * beat) * force],
        t,
        loose,
      );
      if (t > 1.8 && q > 0.14)
        field.each((x, y, i, j) => {
          const d = heart(x, y, t);
          return d > 0 ? ["body", 0.3 * hump(d, (q - 0.14) * 0.5, 0.06) * (1 - q) * (0.4 + scatter(i, j))] : null;
        });
      return loose;
    },
  };
}

/** A globe filled as far as a goal is, from what it was when last seen. Both from 0 to 1. */
export function globePicture(from: number, to: number): Picture {
  return {
    rests: 5,
    draw(field, t) {
      const [full, stir] = [lerp(from, to, ease((t - 0.2) / 1.6)), from === to ? 0 : hump(t, 1, 0.8)];
      const calm = 1 - ease((t - 2) / 3);
      const level = -0.9 + 1.8 * full;
      field.clear(1);
      field.soft(
        globe,
        (x, y, d) => {
          const under = y - level - (0.02 + 0.05 * stir + 0.02 * calm) * sin(5 * x + t * 2);
          return under > 0 ? ["quiet", d > -0.07 ? 0.6 : 0.2] : ["money", under > -0.1 ? 1.2 : 0.92];
        },
        t,
      );
      return max(0.25 * stir, 0.8 * (1 - ease(t / 1.4)));
    },
  };
}
