import { clamp, ease, lerp, LOOSE, looseSymbol, RAMP, scatter } from "@/components/symbols/field";

/**
 * The front page's streams: strands of symbols that curl in from every side and
 * end at the logo, each colour turning into the next. Only sums here; the
 * canvas is in streams-stage.ts.
 *
 * Everything that doesn't move is worked out once for a size of screen. A frame
 * then only asks how dense each cell is, and the stage redraws the few cells
 * that changed.
 */
export type Box = { left: number; top: number; right: number; bottom: number };
type Rgb = [number, number, number];

const TURN = Math.PI * 2;
/** Strands near the logo. Further out each one parts in two, so they stay as close together. */
const STRANDS = 12;
const CURL = 0.95;
/** Cells are taller than wide, so a circle of them is drawn a little flat. */
const FLAT = 1.12;

/* ── Colour ─────────────────────────────────────────────────────────── */

/** How many colours there are around the logo. */
export const HUES = 48;

function toLch(rgb: Rgb): [number, number, number] {
  const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), Math.atan2(B, A)];
}
function toRgb(L: number, C: number, H: number): Rgb {
  const [A, B] = [C * Math.cos(H), C * Math.sin(H)];
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const light = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return light.map((v) => Math.round(255 * clamp(v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055))) as Rgb;
}

/**
 * The logo's four colours as a ring: Body, Ask, Mind, Money and back. Between
 * two of them it passes through the hues that lie between, never through grey.
 */
export function ringOfColours(body: Rgb, ask: Rgb, mind: Rgb, money: Rgb): Rgb[] {
  const stops = [body, ask, mind, money].map(toLch);
  for (let i = 1; i < 4; i++) while (stops[i][2] > stops[i - 1][2]) stops[i][2] -= TURN;
  let back = stops[0][2];
  while (back > stops[3][2]) back -= TURN;
  stops.push([stops[0][0], stops[0][1], back]);
  return Array.from({ length: HUES }, (_, h) => {
    const p = (h / HUES) * 4;
    const [a, b, k] = [stops[Math.floor(p)], stops[Math.floor(p) + 1], ease(p % 1)];
    return toRgb(lerp(a[0], b[0], k), lerp(a[1], b[1], k) * (1 - 0.12 * Math.sin(k * Math.PI)), lerp(a[2], b[2], k));
  });
}

/** Where on the ring a direction from the logo is: Body above it, Ask left, Mind below left, Money below right. */
export function ringAt(angle: number): number {
  const a = ((((1.5 * Math.PI - angle) % TURN) + TURN) % TURN) / TURN;
  if (a < 1 / 6) return a * 1.5;
  if (a < 1 / 3) return 0.25 + (a - 1 / 6) * 1.5;
  return 0.5 + (a - 1 / 3) * 0.75;
}
const hueOf = (place: number) => Math.floor((((place % 1) + 1) % 1) * HUES);

/* ── The logo, in its own 100 units (brand-shape.ts) ─────────────────── */

const OUTER = [[50, 13], [91, 84], [9, 84]];
const INNER = [[50, 33.5], [75, 75], [28.5, 68]];
/** The outline has the colour of the text. */
export const INK = HUES;

function toPolygon(points: number[][], x: number, y: number): number {
  let [d, side] = [Infinity, 1];
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [[ax, ay], [bx, by]] = [points[i], points[j]];
    const t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2));
    d = Math.min(d, Math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t));
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) side = -side;
  }
  return side * d;
}
/** Strength and colour of a spot in the logo, 0 for one to be left empty, or null outside it. */
function logoAt(u: number, v: number): [number, number] | 0 | null {
  if (u < -14 || u > 114 || v < -10 || v > 104) return null;
  const edge = toPolygon(OUTER, u, v);
  const line = clamp((4.2 - Math.abs(edge)) / 2.6 + 0.7);
  const middle = clamp((4.4 - toPolygon(INNER, u, v)) / 2.6 + 0.7) * 0.95;
  if (Math.max(line, middle) > 0.1) return line > middle ? [line, INK] : [middle, hueOf(clamp((v - 26) / 50) ** 1.15 * (0.5 + 0.25 * clamp((u - 26) / 50)))];
  return edge < 8 ? 0 : null;
}

/* ── Symbols ─────────────────────────────────────────────────────────── */

export const GLYPHS = [...new Set(RAMP + LOOSE.join(""))];
const LEVELS = RAMP.length;
/** How strongly each symbol is drawn: the denser, the stronger. */
export const GLYPH_ALPHA = GLYPHS.map((glyph, i) => (i < LEVELS ? 0.28 + (0.72 * (i + 0.5)) / LEVELS : [0.4, 0.65, 0.9][LOOSE.findIndex((set) => set.includes(glyph))]));
const GLYPH_INDEX = new Map(GLYPHS.map((glyph, i) => [glyph, i]));

/* ── The strands ─────────────────────────────────────────────────────── */

const [UNITS, STEPS] = [32, 16];
/** Smooth noise along each strand, going round after UNITS. */
function unevenness(strand: number): Float32Array {
  return Float32Array.from({ length: UNITS * STEPS }, (_, q) => {
    const at = Math.floor(q / STEPS);
    return lerp(scatter(at, strand), scatter((at + 1) % UNITS, strand), ease((q % STEPS) / STEPS));
  });
}
const along = (table: Float32Array, x: number) => table[Math.floor(x * STEPS) & (UNITS * STEPS - 1)];

export type Layout = {
  width: number;
  height: number;
  cell: { width: number; height: number };
  /** Everything that must stay readable. */
  clear: Box[];
  /** The bar at the top. It has its own edge, so the streams can come close to it. */
  header: Box;
  /** Where the logo goes. */
  mark: Box;
};

/** The streams for one size of screen. */
export class Streams {
  readonly columns: number;
  readonly rows: number;
  /** By cell: its place in GLYPHS plus one, or 0 for nothing. */
  readonly glyph: Uint8Array;
  /** By cell: a colour of the ring, or INK. */
  readonly hue: Uint8Array;
  private readonly open: Float32Array;
  private readonly logo: Uint8Array;
  /** The cells a strand can pass through. */
  private readonly cells: Int32Array;
  private readonly angle: Float32Array;
  private readonly depth: Float32Array;
  private readonly away: Float32Array;
  private readonly most: Float32Array;
  private readonly narrow: boolean;
  private readonly x: number;
  private readonly y: number;
  private readonly radius: number;
  private readonly beats = [0, 1].map((z) => Array.from({ length: STRANDS * (z + 1) }, (_, n) => [unevenness(n * 2 + z * 90), unevenness(n * 2 + 1 + z * 90)]));

  constructor(private readonly at: Layout) {
    const { width, height, cell, clear, header, mark } = at;
    this.columns = Math.ceil(width / cell.width);
    this.rows = Math.ceil(height / cell.height);
    this.narrow = width < 768;
    // On a phone the logo leaves room at its sides for the words to come in.
    const size = Math.min((mark.right - mark.left) * (this.narrow ? 0.66 : 0.8), (mark.bottom - mark.top) * 1.08);
    const [left, top] = [(mark.left + mark.right - size) / 2, (mark.top + mark.bottom) / 2 - size * 0.485];
    [this.x, this.y, this.radius] = [left + size / 2, top + size * 0.6, size * 0.46];

    const all = this.columns * this.rows;
    this.glyph = new Uint8Array(all);
    this.hue = new Uint8Array(all);
    this.open = new Float32Array(all);
    this.logo = new Uint8Array(all);
    const [cells, angle, depth, away, most]: number[][] = [[], [], [], [], []];
    for (let j = 0; j < this.rows; j++)
      for (let i = 0; i < this.columns; i++) {
        const q = j * this.columns + i;
        const [x, y] = [(i + 0.5) * cell.width, (j + 0.5) * cell.height];
        let open = ease((y - header.bottom - 3) / 16);
        for (const box of clear) {
          const d = Math.hypot(Math.max(box.left - x, x - box.right, 0), Math.max(box.top - y, y - box.bottom, 0));
          open = Math.min(open, ease((d - (this.narrow ? 8 : 12)) / (this.narrow ? 30 : 52)));
        }
        this.open[q] = open;
        const logo = logoAt(((x - left) / size) * 100, ((y - top) / size) * 100);
        if (logo !== null) {
          this.logo[q] = 1;
          if (logo) {
            this.glyph[q] = 1 + Math.min(LEVELS - 1, Math.floor(logo[0] * LEVELS));
            this.hue[q] = logo[1];
          }
          continue;
        }
        const [dx, dy] = [x - this.x, (y - this.y) * FLAT];
        const r = Math.hypot(dx, dy);
        const b = Math.log(Math.max(r, 8) / this.radius);
        const a = Math.atan2(dy, dx) + CURL * b;
        const place = ringAt(a);
        // From Money back to Body is the longest way round, through yellow: keep that part faint.
        const m = open * ease((r / this.radius - 0.7) / 0.5) * (place > 0.8 ? lerp(1, 0.42, Math.sin(((place - 0.8) / 0.2) * Math.PI)) : 1);
        if (m < 0.05) continue;
        this.hue[q] = hueOf(place);
        cells.push(q);
        angle.push(a);
        depth.push(b);
        away.push(r);
        most.push(m);
      }
    this.cells = Int32Array.from(cells);
    [this.angle, this.depth, this.away, this.most] = [angle, depth, away, most].map((list) => Float32Array.from(list));
  }

  /** The symbols at `t` seconds. */
  frame(t: number) {
    const thin = this.narrow ? 13 : 19;
    for (let k = 0; k < this.cells.length; k++) {
      const [a, b, r, q] = [this.angle[k], this.depth[k], this.away[k], this.cells[k]];
      const sway = 0.16 * Math.sin(b * 3.1 + t * 0.22 + a * 2) + 0.1 * Math.sin(b * 6 - t * 0.17);
      let s = 0;
      for (let z = 0; z < 2; z++) {
        const show = z ? ease((b - 0.75) / 0.45) : 1 - ease((b - 0.95) / 0.5);
        if (!show) continue;
        const n = STRANDS * (z + 1);
        const f = (a * n) / TURN + sway;
        const strand = Math.round(f);
        const [wide, beat] = this.beats[z][((strand % n) + n) % n];
        const d = ((Math.abs(f - strand) * TURN) / n) * r / (thin * (0.75 + 0.6 * along(wide, b * 2.4 + t * 0.2)));
        if (d < 2.5) s = Math.max(s, show * Math.exp(-d * d) * (0.38 + 0.75 * along(beat, b * 7 + t * 0.6)));
      }
      const v = this.most[k] * (s * 0.98 + 0.075);
      this.glyph[q] = v < 0.05 ? 0 : 1 + Math.min(LEVELS - 1, Math.floor(v * LEVELS));
    }
  }

  /** What to draw in a cell while things settle: the symbol itself, or one about as dense. */
  settling(q: number, t: number, loose: number): number {
    const glyph = this.glyph[q];
    const [i, j] = [q % this.columns, Math.floor(q / this.columns)];
    const z = scatter(i, j);
    if (!glyph || z >= loose) return glyph;
    return 1 + GLYPH_INDEX.get(looseSymbol((glyph - 0.5) / LEVELS, scatter(i + Math.floor(t * 9 + z * 7) * 31, j)))!;
  }

  /** Whether something this wide fits here without touching the words on the page or the logo. */
  fits(x: number, y: number, half: number): boolean {
    return [-half, 0, half].every((d) => {
      const [i, j] = [Math.floor((x + d) / this.at.cell.width), Math.floor(y / this.at.cell.height)];
      const q = j * this.columns + i;
      return i > 0 && j > 0 && i < this.columns && j < this.rows && this.open[q] > 0.8 && !this.logo[q];
    });
  }

  /**
   * The way in along the strand nearest to `towards`: a place for every step
   * from 0, at the edge, to 1. Null where there's no room to travel.
   */
  path(towards: number, half: number): ((step: number) => [number, number]) | null {
    const strand = (Math.round((towards * STRANDS) / TURN) / STRANDS) * TURN;
    const place = (r: number): [number, number] => {
      const a = strand - CURL * Math.log(r / this.radius);
      return [this.x + Math.cos(a) * r, this.y + (Math.sin(a) * r) / FLAT];
    };
    const { width, height, header } = this.at;
    const near = this.radius * (this.narrow ? 1.3 : 1.62);
    let far = near;
    while (far < width) {
      const [x, y] = place(far + 12);
      if (x < half + 4 || x > width - half - 4 || y < header.bottom + 18 || y > height - 14) break;
      far += 12;
    }
    return far - near < 24 ? null : (step) => place(lerp(far, near, step));
  }
}
