import { clamp, ease, hump, lerp, looseSymbol, noise, RAMP, scatter } from "@/components/symbols/field";
import { badge, earthMedal, EDGE, FRAME, GLOBE, globe, LANDS, MOON_RESTS, onOrbit, orbit, satellite, type Shape, TONES } from "@/modules/home/lib/world/badge-art";
import { type Arrival, type RankId, RANKS } from "@/modules/home/lib/world/ranks";

/**
 * How a new rank arrives, drawn on a canvas. Every rank-up starts as soft
 * symbols and ends as the badge, each in its own way; a step inside a rank is
 * shorter. It plays once and then stands still. rank-reveal.tsx puts it on the
 * page and loads this only when there is something to play.
 */

/** The canvas's own units. The badge is `BADGE` wide around (X, Y), its stones at STONES. */
export const STAGE = { width: 340, height: 330 } as const;
const { width: W, height: H } = STAGE;
const BADGE = 224;
const [X, Y, STONES] = [W / 2, 146, 288];
const TAU = Math.PI * 2;
const UNIT = BADGE / FRAME.size;

/** What the symbols can be coloured with: --rank-* in rank-badge.css. */
type Colour = RankId | "land" | "quiet";
/** The second colour of each rank's symbols. */
const TRIM: Record<RankId, Colour> = { bronze: "bronze", silver: "silver", gold: "gold", platinum: "silver", moon: "silver", earth: "land", sun: "gold" };

type Pen = CanvasRenderingContext2D;
type Stage = { pen: Pen; rank: RankId; was: RankId | null; step: number; colour: (name: Colour, alpha?: number) => string; pictures: Partial<Record<RankId, HTMLCanvasElement>>; sheet: HTMLCanvasElement; scale: number };

/* ── Badges ── */

function paint(pen: Pen, shapes: Shape[], rank: RankId, whole = true) {
  const [outside, between] = EDGE.large;
  pen.fillStyle = pen.strokeStyle = TONES[rank].ink;
  pen.lineJoin = "round";
  const edges = shapes.map((s) => new Path2D(s.edge));
  if (whole) {
    pen.lineWidth = outside;
    for (const e of edges) pen.stroke(e);
  }
  pen.lineWidth = between;
  shapes.forEach((s, i) => {
    pen.fillStyle = TONES[rank].ink;
    pen.fill(edges[i]);
    pen.stroke(edges[i]);
    for (const { d, fill } of s.surfaces) {
      pen.fillStyle = fill;
      pen.fill(new Path2D(d));
    }
  });
}
/** Draws in the badge's own units instead of the stage's. */
function inFrame(pen: Pen, draw: () => void, size = BADGE) {
  pen.save();
  pen.translate(X - size / 2, Y - size / 2);
  pen.scale(size / FRAME.size, size / FRAME.size);
  pen.translate(-FRAME.from, -FRAME.from);
  draw();
  pen.restore();
}
/** A whole badge, painted once and then only copied. */
function picture(stage: Stage, rank: RankId): HTMLCanvasElement {
  const kept = stage.pictures[rank];
  if (kept) return kept;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.round(BADGE * stage.scale);
  const pen = canvas.getContext("2d")!;
  pen.scale(canvas.width / FRAME.size, canvas.width / FRAME.size);
  pen.translate(-FRAME.from, -FRAME.from);
  paint(pen, badge(rank), rank);
  return (stage.pictures[rank] = canvas);
}
function put({ pen }: Stage, image: HTMLCanvasElement, size: number = BADGE, x: number = X, y: number = Y) {
  pen.drawImage(image, x - size / 2, y - size / 2, size, size);
}

/** A band of light across the badge. */
function glint(stage: Stage, along: number, strength: number) {
  if (along <= 0 || along >= 1) return;
  const { sheet } = stage;
  sheet.width = sheet.height = BADGE;
  const pen = sheet.getContext("2d")!;
  pen.drawImage(picture(stage, stage.rank), 0, 0, BADGE, BADGE);
  pen.globalCompositeOperation = "source-in";
  const at = -0.4 + 1.8 * along;
  const light = pen.createLinearGradient(0, 0, BADGE, BADGE * 0.45);
  for (const [stop, alpha] of [[at - 0.16, 0], [at, strength], [at + 0.16, 0]]) light.addColorStop(clamp(stop), `rgb(255 255 255 / ${stop < 0 || stop > 1 ? 0 : alpha})`);
  pen.fillStyle = light;
  pen.fillRect(0, 0, BADGE, BADGE);
  put(stage, sheet);
}
function glow({ pen, colour }: Stage, strength: number, name: Colour) {
  if (strength <= 0.01) return;
  const light = pen.createRadialGradient(X, Y, 0, X, Y, Y);
  light.addColorStop(0, colour(name, 0.75 * strength));
  light.addColorStop(1, colour(name, 0));
  pen.fillStyle = light;
  pen.fillRect(0, 0, W, H);
}

/* ── Symbols ── */

const letters = (pen: Pen, size: number) => {
  pen.font = `700 ${size}px ui-monospace, Menlo, "DejaVu Sans Mono", monospace`;
  pen.textAlign = "center";
  pen.textBaseline = "middle";
};
/** One symbol, as dense as `strength`. `loose` is how likely it is to keep changing. */
function symbol(pen: Pen, strength: number, loose: number, i: number, j: number, t: number, x: number, y: number) {
  const said =
    scatter(i + 9, j) < loose
      ? looseSymbol(strength, scatter(i * 3 + Math.floor(t * 9 + scatter(i, j) * 9), j))
      : RAMP[Math.min(RAMP.length - 1, Math.floor(clamp(strength) * RAMP.length))];
  pen.fillText(said, x, y);
}

const CELL = { width: 4.1, height: 6.8 };
const COLUMNS = Math.floor(BADGE / CELL.width);
const ROWS = Math.floor(BADGE / CELL.height);
const LETTER = 7.2;
/** Goes over the cells of the badge's square. `x` and `y` run from -1 to 1. */
function eachCell(visit: (cell: { q: number; i: number; j: number; x: number; y: number; at: readonly [number, number] }) => void) {
  for (let j = 0; j < ROWS; j++) {
    for (let i = 0; i < COLUMNS; i++) {
      const [x, y] = [((i + 0.5) / COLUMNS - 0.5) * 2, ((j + 0.5) / ROWS - 0.5) * 2];
      visit({ q: j * COLUMNS + i, i, j, x, y, at: [X + (x * BADGE) / 2, Y + (y * BADGE) / 2] });
    }
  }
}

type Cells = { strength: Float32Array; trim: Uint8Array };
const read = new Map<RankId, Cells>();
/** A badge as cells: how light each one is, and whether it is in the rank's second colour. */
function cellsOf(rank: RankId): Cells {
  const kept = read.get(rank);
  if (kept) return kept;
  const fine = 4;
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [COLUMNS * fine, ROWS * fine];
  const pen = canvas.getContext("2d", { willReadFrequently: true })!;
  pen.scale(canvas.width / FRAME.size, canvas.height / FRAME.size);
  pen.translate(-FRAME.from, -FRAME.from);
  paint(pen, badge(rank), rank);
  const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
  const out: Cells = { strength: new Float32Array(COLUMNS * ROWS), trim: new Uint8Array(COLUMNS * ROWS) };
  const parts = (hex: string) => [1, 3, 5].map((n) => parseInt(hex.slice(n, n + 2), 16));
  const [main, trim] = [parts(TONES[rank].main), parts(TONES[rank].metal[1])];
  eachCell(({ q, i, j }) => {
    const sum = [0, 0, 0, 0];
    for (let n = 0; n < fine * fine; n++) {
      const p = ((j * fine + Math.floor(n / fine)) * canvas.width + i * fine + (n % fine)) * 4;
      const alpha = data[p + 3] / 255;
      for (let k = 0; k < 3; k++) sum[k] += data[p + k] * alpha;
      sum[3] += alpha;
    }
    if (sum[3] < fine * fine * 0.45) return;
    const mean = sum.slice(0, 3).map((v) => v / sum[3]);
    const from = (other: number[]) => mean.reduce((n, v, k) => n + (v - other[k]) ** 2, 0);
    out.strength[q] = 0.14 + 0.86 * clamp(((0.3 * mean[0] + 0.55 * mean[1] + 0.15 * mean[2]) / 255) * 1.15);
    out.trim[q] = from(trim) < from(main) ? 1 : 0;
  });
  read.set(rank, out);
  return out;
}
const colourOf = (rank: RankId, trim: number): Colour => (trim ? TRIM[rank] : rank);

/** When a spot comes in: the middle first, then up both sides. */
const turnOf = (x: number, y: number) => {
  const r = Math.hypot(x, y - 0.04);
  return r < 0.46 ? r * 0.25 : 0.14 + (0.76 * Math.atan2(Math.abs(x), y - 0.04)) / Math.PI;
};

/** The rank before comes loose and gathers in a ball, and `next` grows out of it up both sides. */
function gather({ pen, colour, was }: Stage, t: number, next: Cells | null, rank: RankId, fade: number) {
  if (fade <= 0) return;
  const old = was && cellsOf(was);
  const grown = next ? ease((t - 0.4) / 1.35) * 1.25 : 0;
  const leaving = ease((t - 0.4) / 1.35) * 1.25;
  const loose = old ? Math.max(0.85 * hump(t, 0.75, 0.55), 1 - ease((t - 0.7) / 1.1)) : 1 - ease((t - 0.5) / 1.2);
  letters(pen, LETTER);
  eachCell(({ q, i, j, x, y, at }) => {
    const late = scatter(i, j + 7);
    if (next?.strength[q] && grown - turnOf(x, y) - 0.1 * late > 0.07) {
      pen.globalAlpha = fade * (0.45 + 0.55 * next.strength[q]);
      pen.fillStyle = colour(colourOf(rank, next.trim[q]));
      return symbol(pen, next.strength[q] * (0.9 + 0.1 * noise(x * 9, y * 9)), loose, i, j, t, ...at);
    }
    if (old?.strength[q] && leaving < 0.1 + 0.75 * late) {
      pen.globalAlpha = fade * (0.45 + 0.55 * old.strength[q]) * ease((t + 0.15) / 0.3);
      pen.fillStyle = colour(colourOf(was!, old.trim[q]));
      return symbol(pen, old.strength[q], loose, i, j, t, ...at);
    }
    const ball = (1 - ease((t - 0.35) / 1.1)) * ease(t / 0.3) * Math.exp(-((Math.max(0, Math.hypot(x, y) - 0.34) / 0.13) ** 2)) * (0.4 + 0.45 * noise(x * 4 + t * 1.6, y * 4));
    if (ball > 0.07) {
      pen.globalAlpha = fade * 0.9;
      pen.fillStyle = colour("quiet");
      symbol(pen, ball, 1, i, j, t, ...at);
    }
  });
  pen.globalAlpha = 1;
}
const soft = (stage: Stage, t: number, fade: number) => gather(stage, t, cellsOf(stage.rank), stage.rank, fade);

/** Symbols along a ring, thinner as it spreads. `along` is how far it has got. */
function ripple({ pen, colour }: Stage, along: number, [from, to]: readonly [number, number], width: number, name: Colour, t: number, strength = 1) {
  const left = strength * (1 - along);
  if (along <= 0 || left <= 0) return;
  letters(pen, 9);
  pen.fillStyle = colour(name);
  for (let row = 0; row * 8 < width; row++) {
    const r = lerp(from, to, along) - row * 8;
    if (r < 4) continue;
    const many = Math.floor((TAU * r) / 8);
    for (let i = 0; i < many; i++) {
      const s = left * (1 - (row * 8) / width) * (0.55 + 0.6 * noise(i * 0.35, row + t * 3));
      if (s < 0.08) continue;
      pen.globalAlpha = 0.35 + 0.65 * clamp(s);
      symbol(pen, s, 0.35, i, row, t, X + Math.cos((i / many) * TAU) * r, Y + Math.sin((i / many) * TAU) * r);
    }
  }
  pen.globalAlpha = 1;
}
/** Symbols that rise like embers, or like fire. */
function rising({ pen, colour }: Stage, t: number, strength: number, colours: Colour[], fire: { high: number; spread: number; many: number; size: number; narrow: number; power: number }) {
  if (strength <= 0) return;
  letters(pen, fire.size);
  for (let i = 0; i < fire.many; i++) {
    const q = (t / (0.8 + 0.8 * scatter(i, 1)) + scatter(i, 2)) % 1;
    const s = (1 - q) ** fire.power * Math.min(1, q * 8);
    if (s < 0.06) continue;
    const side = (scatter(i, 3) - 0.5) * 2;
    const x = X + side * fire.spread * (1 - q * fire.narrow) + Math.sin(t * 3 + i) * 6 * q;
    const y = Y + 108 - q * fire.high * (0.55 + 0.45 * scatter(i, 4)) * (1 - 0.25 * side * side);
    pen.globalAlpha = strength * s;
    pen.fillStyle = colour(colours[Math.min(colours.length - 1, Math.floor(q * colours.length))]);
    symbol(pen, s, 0.5, i, Math.floor(q * 9), t, x, y);
  }
  pen.globalAlpha = 1;
}

/** Shows only what is inside `outline`. */
function through(pen: Pen, outline: () => void, draw: () => void) {
  pen.save();
  pen.beginPath();
  outline();
  pen.clip();
  draw();
  pen.restore();
}
/** Goes a little too far, and comes back. */
const landing = (x: number) => 1 + 2.1 * (clamp(x) - 1) ** 3 + 1.1 * (clamp(x) - 1) ** 2;

/* ── One rank-up for each ── */

type Way = { lasts: number; draw: (stage: Stage, t: number) => void };

/** Embers rise, and the badge cools from the bottom up. */
const bronze: Way = {
  lasts: 3,
  draw(stage, t) {
    const { pen, colour } = stage;
    const cooled = ease((t - 1.3) / 0.9);
    const line = Y + BADGE / 2 - cooled * BADGE;
    soft(stage, t, 1 - ease((t - 1.9) / 0.4));
    rising(stage, t, ease(t / 0.5) * (1 - ease((t - 2) / 0.9)), ["gold", "bronze", "bronze", "quiet"], { high: 210, spread: 105, many: 90, size: 10, narrow: 0.45, power: 1 });
    through(pen, () => pen.rect(0, line, W, H), () => put(stage, picture(stage, stage.rank)));
    if (cooled <= 0 || cooled >= 1) return;
    letters(pen, 9);
    pen.fillStyle = colour("gold");
    for (let i = 0; i < 26; i++) {
      pen.globalAlpha = (0.55 + 0.45 * scatter(i, Math.floor(t * 12))) * (1 - Math.abs(i / 13 - 1) ** 3);
      symbol(pen, pen.globalAlpha, 0.7, i, 1, t, X - 100 + i * 8, line + 3 * Math.sin(i + t * 9));
    }
    pen.globalAlpha = 1;
  },
};

/** A band of light goes across and leaves it behind. */
const silver: Way = {
  lasts: 3,
  draw(stage, t) {
    const { pen, colour } = stage;
    const along = ease((t - 1.25) / 0.95);
    const at = X - 190 + along * 380;
    soft(stage, t, along < 1 ? 1 : 0);
    if (along > 0) {
      through(
        pen,
        () => {
          pen.moveTo(-9, -9);
          pen.lineTo(at + 60, -9);
          pen.lineTo(at - 60, H);
          pen.lineTo(-9, H);
        },
        () => {
          pen.clearRect(0, 0, W, H);
          put(stage, picture(stage, stage.rank));
        },
      );
    }
    if (along > 0 && along < 1) {
      letters(pen, 9);
      pen.fillStyle = colour("silver");
      for (let j = 0; j < 30; j++) {
        for (let i = -4; i <= 4; i++) {
          const s = 1 - Math.abs(i) / 5 - 0.35 * scatter(j, i + Math.floor(t * 14));
          if (s < 0.1) continue;
          const y = 12 + j * 9;
          pen.globalAlpha = s * Math.sin(along * Math.PI);
          symbol(pen, s, 0.4, i, j, t, at + 60 - ((y + 9) / (H + 9)) * 120 + i * 6, y);
        }
      }
      pen.globalAlpha = 1;
    }
    glint(stage, (t - 2.2) / 0.7, 0.75);
  },
};

/** Rays turn behind it as it lands. */
const gold: Way = {
  lasts: 3.2,
  draw(stage, t) {
    const { pen, colour } = stage;
    const out = ease((t - 1.1) / 0.7);
    const shown = out * (1 - ease((t - 2.4) / 0.8));
    const here = ease((t - 1.35) / 0.55);
    letters(pen, 10);
    for (let i = 0; shown > 0 && i < 16; i++) {
      const long = i % 2 ? 9 : 6;
      const a = (i / 16) * TAU + t * 0.28;
      for (let j = 0; j < long * out; j++) {
        const [s, r] = [1 - j / long, 96 + j * 9 * (0.5 + 0.5 * out)];
        pen.fillStyle = colour(j > 5 ? "bronze" : "gold");
        pen.globalAlpha = shown * (0.25 + 0.75 * s);
        symbol(pen, s, 0.25, i, j, t, X + Math.cos(a) * r, Y + Math.sin(a) * r);
      }
    }
    pen.globalAlpha = 1;
    glow(stage, hump(t, 1.7, 0.4) * 0.6, "gold");
    soft(stage, t, 1 - here);
    pen.globalAlpha = here;
    put(stage, picture(stage, stage.rank), BADGE * (0.86 + 0.14 * landing((t - 1.35) / 0.7)));
    pen.globalAlpha = 1;
    glint(stage, (t - 2.3) / 0.7, 0.6);
  },
};

/** Ripples spread from the middle, and it surfaces. */
const platinum: Way = {
  lasts: 3.2,
  draw(stage, t) {
    const { pen } = stage;
    const open = ease((t - 1.3) / 0.9);
    for (let i = 0; i < 4; i++) ripple(stage, clamp((t - 1.2 - i * 0.28) / 1.1), [20, 185], 26, i % 2 ? "silver" : "platinum", t, 0.95);
    soft(stage, t, 1 - ease((t - 1.75) / 0.4));
    if (open > 0) {
      through(
        pen,
        () => {
          for (let i = 0; i <= 60; i++) {
            const a = (i / 60) * TAU;
            const r = open * 140 + (1 - open) * 7 * Math.sin(a * 7 + t * 8);
            pen.lineTo(X + Math.cos(a) * r, Y + Math.sin(a) * r);
          }
        },
        () => put(stage, picture(stage, stage.rank)),
      );
    }
    glint(stage, (t - 2.45) / 0.65, 0.5);
  },
};

/** The moon goes from new to full. What is still in the dark stays symbols. */
const moon: Way = {
  lasts: 3.4,
  draw(stage, t) {
    const { pen, colour } = stage;
    const full = ease((t - 1.15) / 1.3);
    const r = BADGE / 2 + 6;
    const bulge = (1 - 2 * full) * r;
    soft(stage, t, full < 1 ? 1 : 0);
    if (full > 0) {
      through(
        pen,
        () => {
          pen.arc(X, Y, r, -Math.PI / 2, Math.PI / 2);
          pen.ellipse(X, Y, Math.abs(bulge), r, 0, Math.PI / 2, -Math.PI / 2, bulge > 0);
        },
        () => {
          pen.clearRect(0, 0, W, H);
          put(stage, picture(stage, stage.rank));
        },
      );
    }
    if (full > 0 && full < 1) {
      letters(pen, 9);
      pen.fillStyle = colour("moon");
      for (let j = -14; j <= 14; j++) {
        const y = (j / 14) * r * 0.96;
        const s = Math.sin(full * Math.PI) * (0.6 + 0.4 * scatter(j + 20, Math.floor(t * 12)));
        for (let i = 0; i < 3; i++) {
          pen.globalAlpha = s * (1 - i / 3.4);
          symbol(pen, s, 0.5, j, i, t, X + Math.sqrt(1 - (y / r) ** 2) * bulge - i * 6 * (1 - 0.4 * full), Y + y);
        }
      }
      pen.globalAlpha = 1;
    }
    for (let i = 0; i < 3; i++) ripple(stage, clamp((t - 2.2 - i * 0.22) / 1), [100, 180], 12, "moon", t, 0.8);
    glint(stage, (t - 2.4) / 0.7, 0.55);
  },
};

const inside = (land: readonly (readonly [number, number])[], x: number, y: number) =>
  land.reduce((is, [x1, y1], i) => {
    const [x2, y2] = land[(i + 1) % land.length];
    return y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1 ? !is : is;
  }, false);
/** The earth in symbols, turned by so many radians. */
function symbolGlobe({ pen, colour }: Stage, t: number, turn: number, size: number, fade: number) {
  if (fade <= 0 || size <= 0) return;
  const r = (GLOBE.r * UNIT * size) / (BADGE / 2);
  letters(pen, LETTER);
  eachCell(({ i, j, x, y, at }) => {
    const [u, v] = [x / r, (y - ((GLOBE.y - FRAME.from) / FRAME.size - 0.5) * 2) / r];
    const flat = u * u + v * v;
    if (flat > 1 + 0.06 * (scatter(i, j) - 0.5)) return;
    const z = Math.sqrt(Math.max(0, 1 - flat));
    // Back to where that spot is when the earth isn't turned.
    const [x0, z0] = [u * Math.cos(turn) - z * Math.sin(turn), u * Math.sin(turn) + z * Math.cos(turn)];
    const side = z0 < 0 ? -1 : 1;
    const land = LANDS.some((l) => inside(l, side * x0, side * v));
    const light = clamp(0.3 + 0.75 * (z * 0.75 - u * 0.45 - v * 0.4));
    const s = land ? 0.45 + 0.55 * light : 0.12 + 0.45 * light;
    pen.globalAlpha = fade * (0.5 + 0.5 * s);
    pen.fillStyle = colour(land ? "land" : "earth");
    symbol(pen, s, 0.12, i, j, t, ...at);
  });
  pen.globalAlpha = 1;
}
/** A globe of symbols spins and slows down as it turns into the earth. The moon flies round once, drawing the ring, and the medal lands. */
const earth: Way = {
  lasts: 4.3,
  draw(stage, t) {
    const { pen, colour } = stage;
    if (t >= 3.7) return put(stage, picture(stage, stage.rank));
    const turn = -TAU * 2.25 * (1 - clamp((t - 0.3) / 2.1)) ** 2.4;
    const real = ease((t - 1.45) / 0.6);
    gather(stage, t, null, stage.rank, 1 - ease((t - 0.95) / 0.4));
    symbolGlobe(stage, t, turn, ease((t - 0.55) / 0.75), 1 - real);

    const lap = ease((t - 2.05) / 1.05);
    // It goes the long way round, and ends where it started.
    const at = MOON_RESTS + lap * 360;
    const behind = at % 360 > 180 && at % 360 < MOON_RESTS - 6 && lap < 1;
    const ring = (from: number, to: number) => [[from, to], [from - 360, to - 360]] as const;
    const drawn = (low: number, high: number) =>
      ring(MOON_RESTS, at).flatMap(([a, b]) => {
        const [p, q] = [Math.max(low, a), Math.min(high, b)];
        return q - p > 0.5 ? [orbit(p, q)] : [];
      });
    inFrame(pen, () => {
      if (lap > 0) paint(pen, drawn(180, 360), stage.rank);
      if (lap > 0 && behind) paint(pen, [satellite(at)], stage.rank);
      if (real > 0) {
        pen.globalAlpha = real;
        paint(pen, [globe(turn)], stage.rank);
        pen.globalAlpha = 1;
      }
      if (lap > 0) paint(pen, [...drawn(0, 180), ...(behind ? [] : [satellite(at)])], stage.rank);
    });
    // Symbols trail behind the moon.
    if (lap > 0 && lap < 1) {
      letters(pen, 9);
      for (let i = 1; i < 20; i++) {
        const s = (1 - i / 20) * Math.sin(lap * Math.PI) ** 0.5;
        const spot = at - 6 - i * 4.5;
        if (spot < MOON_RESTS || (behind && spot % 360 > 180)) continue;
        const [x, y] = onOrbit(spot, (scatter(i, Math.floor(t * 14)) - 0.5) * 12);
        pen.globalAlpha = s;
        pen.fillStyle = colour(i % 3 ? "moon" : "gold");
        symbol(pen, s, 0.6, i, 2, t, X + (x - 100) * UNIT, Y + (y - 100) * UNIT);
      }
      pen.globalAlpha = 1;
    }
    const lands = clamp((t - 3) / 0.5);
    ripple(stage, clamp((t - 3.1) / 1), [60, 165], 18, "earth", t);
    if (lands > 0) {
      pen.globalAlpha = ease(lands * 7);
      const size = BADGE * (1.35 - 0.35 * landing(lands));
      inFrame(pen, () => paint(pen, earthMedal(), stage.rank, false), size);
      pen.globalAlpha = 1;
    }
  },
};

/** Every rank before it comes round and closes in, and the sun lights. */
const sun: Way = {
  lasts: 4.8,
  draw(stage, t) {
    const { pen } = stage;
    const before = RANKS.slice(0, -1);
    const closing = ease((t - 1.45) / 0.8);
    for (const [i, { id }] of t < 2.35 ? before.entries() : []) {
      const here = ease((t - 0.15 * i) / 0.4);
      const a = (i / before.length) * TAU - Math.PI / 2 + t * 0.9 + closing * 2.4;
      pen.globalAlpha = here * (1 - ease((t - 2.1) / 0.25));
      put(stage, picture(stage, id), 46 * (0.6 + 0.4 * here), X + Math.cos(a) * 118 * (1 - closing), Y + Math.sin(a) * 118 * (1 - closing));
    }
    pen.globalAlpha = 1;
    const fire = ease((t - 2.1) / 0.5) * (1 - ease((t - 3.7) / 1));
    rising(stage, t, fire, ["gold", "gold", "sun", "sun"], { high: 250, spread: 125, many: 190, size: 13, narrow: 0.2, power: 0.7 });
    if (t < 1.5) gather(stage, 0, null, stage.rank, 1 - ease((t - 1.15) / 0.35));
    else if (t < 2.5) gather({ ...stage, was: null }, t - 1.5, cellsOf(stage.rank), stage.rank, 1 - ease((t - 2.25) / 0.2));
    glow(stage, hump(t, 2.35, 0.28), "gold");
    const lit = ease((t - 2.25) / 0.25);
    pen.globalAlpha = lit;
    put(stage, picture(stage, stage.rank), BADGE * (1.28 - 0.28 * landing((t - 2.25) / 0.6)));
    pen.globalAlpha = 1;
    for (let i = 0; i < 2; i++) ripple(stage, clamp((t - 2.35 - i * 0.3) / 0.9), [80, 175], 22, i ? "sun" : "gold", t);
    glint(stage, (t - 3.3) / 0.6, 0.7);
    glint(stage, (t - 4) / 0.7, 0.6);
  },
};

const WAYS: Record<RankId, Way> = { bronze, silver, gold, platinum, moon, earth, sun };

/** A step inside a rank: symbols run up both sides, and one more stone lands. */
const STEP: Way = {
  lasts: 1.6,
  draw(stage, t) {
    const { pen, colour, rank } = stage;
    const { strength } = cellsOf(rank);
    const at = -0.1 + 1.25 * ease(t);
    put(stage, picture(stage, rank), BADGE * (1 + 0.035 * hump(t, 0.95, 0.16)));
    letters(pen, LETTER);
    eachCell(({ q, i, j, x, y, at: [px, py] }) => {
      const s = strength[q] && hump(turnOf(x, y), at, 0.1);
      if (s < 0.12) return;
      // The badge gives way to the symbol.
      pen.globalAlpha = s * 0.85;
      pen.globalCompositeOperation = "destination-out";
      pen.fillRect(px - 2.3, py - 3.7, 4.6, 7.4);
      pen.globalCompositeOperation = "source-over";
      pen.globalAlpha = Math.min(1, s * 1.3);
      pen.fillStyle = colour(rank);
      symbol(pen, 0.4 + 0.6 * s, 0.8, i, j, t, px, py);
    });
    pen.globalAlpha = 1;
    glint(stage, (t - 0.95) / 0.55, 0.5);
  },
};

/** The stones under the badge. The last of them lands; the others are there already, or appear just before it. */
function stones({ pen, colour, rank, step }: Stage, t: number, others: "there" | "appear") {
  const { ink, gem } = TONES[rank];
  for (let i = 0; i < step; i++) {
    const last = i === step - 1;
    const down = last ? ease((t - 0.62) / 0.3) : 1;
    if (down <= 0) continue;
    // The others make room for it.
    const x = X + (i - (step - 1) / 2 + (last ? 0 : (1 - ease(t / 0.4)) * 0.5)) * 24;
    const y = STONES - (1 - down) * 60;
    const half = (r: number, side: 1 | -1, fill: string) => {
      pen.fillStyle = fill;
      pen.beginPath();
      pen.moveTo(x, y - r * 1.25);
      pen.lineTo(x + r * side, y);
      pen.lineTo(x, y + r * 1.25);
      pen.fill();
    };
    pen.globalAlpha = last ? Math.min(1, down * 2) : others === "there" ? 1 : ease(t / 0.4);
    half(9, 1, ink);
    half(9, -1, ink);
    half(6.8, 1, gem[2]);
    half(6.8, -1, gem[0]);
    const out = clamp((t - 0.9) / 0.5);
    if (last && out > 0 && out < 1) {
      letters(pen, 9);
      pen.fillStyle = colour(rank);
      pen.globalAlpha = 1 - out;
      for (let n = 0; n < 14; n++) symbol(pen, 0.8 - out * 0.6, 0.5, n, 1, t, x + Math.cos((n / 14) * TAU) * (12 + out * 24), y + Math.sin((n / 14) * TAU) * (12 + out * 18));
    }
    pen.globalAlpha = 1;
  }
}

const SETTLED = 9;
/** Plays it once. Returns what stops it. */
export function play(canvas: HTMLCanvasElement, arrival: Arrival): () => void {
  const pen = canvas.getContext("2d")!;
  const scale = Math.min(2, devicePixelRatio || 1) * Math.max(1, canvas.clientWidth / W);
  [canvas.width, canvas.height] = [Math.round(W * scale), Math.round(H * scale)];
  const style = getComputedStyle(canvas);
  const names = new Map<string, string>();
  const stage: Stage = {
    pen,
    scale,
    rank: arrival.rank.id,
    was: arrival.was === null ? null : RANKS[arrival.was].id,
    step: arrival.rank.step,
    pictures: {},
    sheet: document.createElement("canvas"),
    // Asked for every symbol, so each is only made once.
    colour(name, alpha = 1) {
      const key = `${name}/${alpha}`;
      let made = names.get(key);
      if (!made) names.set(key, (made = `hsl(${style.getPropertyValue(`--rank-${name}`)} / ${alpha})`));
      return made;
    },
  };
  const way = arrival.kind === "step" ? STEP : WAYS[stage.rank];
  function frame(t: number) {
    pen.setTransform(scale, 0, 0, scale, 0, 0);
    pen.clearRect(0, 0, W, H);
    way.draw(stage, t);
    // After a rank-up they come as the badge comes to rest.
    if (arrival.kind === "step") stones(stage, t, "there");
    else stones(stage, t - way.lasts + 1.5, "appear");
  }
  let next = 0;
  let start: number | null = null;
  const go = (now: number) => {
    start ??= now;
    const t = (now - start) / 1000;
    if (t >= way.lasts) return frame(SETTLED);
    frame(t);
    next = requestAnimationFrame(go);
  };
  next = requestAnimationFrame(go);
  return () => cancelAnimationFrame(next);
}
