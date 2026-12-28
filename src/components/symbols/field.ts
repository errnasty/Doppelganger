/**
 * The symbol art's sums: a grid of cells, each with a strength from 0 to 1 and
 * a colour, drawn as a character from faint to dense. Nothing here touches the
 * page. The pictures are in pictures.ts, and symbol-art.tsx puts them on screen.
 *
 * A shape is a distance: below zero is inside it. Two shapes turn into each
 * other by blending their distances, so nothing has to appear or vanish.
 */
export const RAMP = "·:-=+*#%@";
/** What stands in for a cell while it hasn't settled: faint, middling, dense. */
export const LOOSE = ["·.,:'~", "-=+~<>;/", "*#%@&?$="];

/** How big a cell is, in CSS pixels. */
export const CELL = { width: 6, height: 10 } as const;

/** "given" is the canvas's own `color`. */
export type Colour = "ink" | "quiet" | "accent" | "given" | "strength" | "stamina" | "knowledge" | "body" | "mind" | "money" | "ask" | "logo-body" | "logo-mind" | "logo-money" | "logo-ask";
export type Shape = (x: number, y: number, t: number) => number;
/** The colour of a spot in a shape, and how strong it is there. */
export type Paint = (x: number, y: number, d: number, i: number, j: number) => [Colour, number];

export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const ease = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));
/** A hump of 1 around `at`, about `wide` to each side. */
export const hump = (x: number, at: number, wide: number) => Math.exp(-(((x - at) / wide) ** 2));

/** The same number between 0 and 1 for the same spot, every time. */
export function scatter(x: number, y = 0): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function noise(x: number, y: number): number {
  const [X, Y] = [Math.floor(x), Math.floor(y)];
  const [f, g] = [x - X, y - Y];
  const [u, v] = [f * f * (3 - 2 * f), g * g * (3 - 2 * g)];
  return lerp(lerp(scatter(X, Y), scatter(X + 1, Y), u), lerp(scatter(X, Y + 1), scatter(X + 1, Y + 1), u), v);
}

/** Any symbol about as dense as `strength`. */
export function looseSymbol(strength: number, random: number): string {
  const set = LOOSE[strength < 0.3 ? 0 : strength < 0.55 ? 1 : 2];
  return set[Math.floor(random * set.length) % set.length];
}

export const blend =
  (a: Shape, b: Shape, k: number): Shape =>
  (x, y, t) =>
    k <= 0 ? a(x, y, t) : k >= 1 ? b(x, y, t) : lerp(a(x, y, t), b(x, y, t), k);

/** Whether a colour moving down the picture has reached this cell. There is no hard line. */
export const reached = (y: number, sweep: number, i: number, j: number) => (1.1 - y) / 2.2 + 0.22 * (scatter(i, j + 5) - 0.5) < sweep;

/** The cells of one picture. */
export class Field {
  readonly columns: number;
  readonly rows: number;
  readonly strength: Float32Array;
  readonly colour: Colour[];
  /** Letters that stand for themselves, by cell. */
  private marks = new Map<number, string>();
  private size = 1;
  private lift = 0;

  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.columns = Math.max(1, Math.floor(width / CELL.width));
    this.rows = Math.max(1, Math.floor(height / CELL.height));
    this.strength = new Float32Array(this.columns * this.rows);
    this.colour = new Array<Colour>(this.columns * this.rows).fill("quiet");
  }

  /** Empties it. `scale` is how much of the room a shape from -1 to 1 fills, `lift` how far up it sits. */
  clear(scale = 0.94, lift = 0) {
    this.strength.fill(0);
    this.marks.clear();
    this.size = (Math.min(this.width, this.height) / 2) * scale;
    this.lift = lift;
  }

  /** Puts a letter in a cell, with room around it so it can be read. */
  mark(i: number, j: number, letter: string) {
    for (let b = j - 1; b <= j + 1; b++)
      for (let a = i - 1; a <= i + 1; a++) if (a >= 0 && b >= 0 && a < this.columns && b < this.rows) this.strength[b * this.columns + a] = 0;
    const q = j * this.columns + i;
    this.marks.set(q, letter);
    this.strength[q] = 1;
    this.colour[q] = "ink";
  }

  /** Goes over every cell, in the shape's own measure with y up. The strongest wins where two overlap. */
  each(at: (x: number, y: number, i: number, j: number) => [Colour, number] | null) {
    for (let j = 0; j < this.rows; j++)
      for (let i = 0; i < this.columns; i++) {
        const x = ((i + 0.5) * CELL.width - this.width / 2) / this.size;
        const y = (this.height / 2 - (j + 0.5) * CELL.height) / this.size - this.lift;
        const cell = at(x, y, i, j);
        const q = j * this.columns + i;
        if (cell && cell[1] > this.strength[q]) {
          this.strength[q] = Math.min(1, cell[1]);
          this.colour[q] = cell[0];
        }
      }
  }

  /** A shape, uneven inside and thinning out to dots around it. `loose` spreads it, from 0 to 1. */
  soft(shape: Shape, paint: Paint, t: number, loose = 0) {
    this.each((x, y, i, j) => {
      const d = shape(x, y, t);
      if (d > 0.5 + 0.3 * loose) return null;
      const n = noise(x * 3.2 + t * 0.22 + 9, y * 3.6 - t * 0.16 + 9);
      const [colour, m] = paint(x, y, d, i, j);
      if (d < 0) return [colour, clamp((0.6 + 0.42 * n) * m) * (1 - 0.35 * loose * scatter(i, j + 3))];
      const reach = 0.13 + 0.2 * loose;
      return [colour, (0.5 + 0.25 * loose) * Math.exp(-((d / reach) ** 2)) * (0.35 + 0.8 * n) * Math.min(1, m * 1.3)];
    });
  }

  /** The character of a cell, or "" for one too faint to draw. While loose, some of them keep changing. */
  symbol(i: number, j: number, t: number, loose = 0): string {
    const v = this.strength[j * this.columns + i];
    if (v < 0.06) return "";
    const mark = this.marks.get(j * this.columns + i);
    if (mark) return mark;
    if (scatter(i * 3, j) < loose * 1.4) return looseSymbol(v, scatter(i * 3 + Math.floor(t * 7 + scatter(i, j) * 9), j));
    return RAMP[Math.min(RAMP.length - 1, Math.floor(v * RAMP.length))];
  }
}

/**
 * The symbol standing in for letter `i` of `n`, or null once the letter itself
 * is there. `p` runs from 0 to 1, and the first letters settle first.
 */
export function standIn(i: number, n: number, p: number, ms: number): string | null {
  if (p >= 1) return null;
  const late = clamp(i / n + 0.25 * scatter(i, n) - 0.12);
  const mine = (p - 0.6 * late) / 0.4;
  if (mine >= 1) return null;
  const turn = mine <= 0 ? Math.floor(ms / 190 + scatter(i) * 9) : Math.floor(mine * 7) + 40;
  return looseSymbol(0.2 + 0.7 * scatter(i), scatter(i, turn));
}

/**
 * An answer still being written, with symbols for its last few letters. Only
 * letters change, and never inside a link, code or a citation, so the Markdown
 * around them means the same.
 */
export function looseTail(markdown: string, most = 9): string {
  const line = markdown.slice(markdown.lastIndexOf("\n") + 1);
  if (/(?:\]\([^)]*|<[^>]*|\[[^\]]*|`[^`]*|\S*\/\S*)$/.test(line.slice(-300))) return markdown;
  const loose = line.slice(-most);
  const settled = markdown.length - loose.length;
  return markdown.slice(0, settled) + loose.replace(/\p{L}/gu, (_, i: number) => "·:;%?"[Math.floor(scatter(settled + i, 7) * 5)]);
}

/** Always the same symbols for the same length, so a hidden amount says nothing about itself. */
export const standIns = (length: number) => Array.from({ length }, (_, i) => looseSymbol(0.6, scatter(i, 40))).join("");
