import { isStill } from "@/lib/ui/motion";
import { CELL, type Colour, Field } from "./field";
import { type EmptyArt, emptyPicture, globePicture, heartPicture, levelPicture, logoPicture, type Picture, routePicture, routeStops, thinkingPicture } from "./pictures";

/** Which picture, and what it's made from. Plain values, so a server component can ask for one. */
export type Art =
  | { kind: "logo" }
  | { kind: "empty"; art: EmptyArt }
  /** The tabs being read, in turn. */
  | { kind: "thinking"; tabs: Colour[] }
  | { kind: "route"; path: string; heart: { at: number; value: number }[] }
  | { kind: "level"; level: number }
  | { kind: "heart"; rate: number; rested: number }
  | { kind: "globe"; from: number; to: number };

const TOKENS: Record<Colour, string> = {
  ink: "--foreground",
  quiet: "--muted-foreground",
  accent: "--brand",
  body: "--tab-body",
  mind: "--tab-mind",
  money: "--tab-money",
  ask: "--tab-ask",
  "logo-body": "--logo-body",
  "logo-mind": "--logo-mind",
  "logo-money": "--logo-money",
  "logo-ask": "--logo-ask",
};
const FRAME_MS = 30;
const EACH_TAB_S = 1.8;

/** The pictures that have already played since the app was opened. */
const played = new Set<string>();

/**
 * Plays a picture on a canvas. It moves only while it can be seen, and stops
 * for good once it has settled. With a `once` it plays the first time that name
 * comes up, and is already settled after that.
 */
export function play(canvas: HTMLCanvasElement, first: Art, once?: string) {
  const pen = canvas.getContext("2d");
  let art = first;
  let picture = make();
  let field: Field | null = null;
  let colours = {} as Record<Colour, string>;
  let [t, last, frame] = [once && played.has(once) ? picture.rests : 0, 0, 0];
  let seen = false;

  function make(): Picture {
    switch (art.kind) {
      case "logo":
        return logoPicture;
      case "empty":
        return emptyPicture(art.art);
      case "thinking":
        return thinkingPicture((t) => (art.kind === "thinking" && art.tabs[Math.floor(t / EACH_TAB_S) % art.tabs.length]) || "ask");
      case "route":
        return routePicture(routeStops(art.path, art.heart));
      case "level":
        return levelPicture(art.level);
      case "heart":
        return heartPicture(art.rate, art.rested);
      case "globe":
        return globePicture(art.from, art.to);
    }
  }

  function draw() {
    if (!field || !pen) return;
    const at = isStill() ? (picture.still ?? picture.rests) : Math.min(t, picture.rests);
    const loose = picture.draw(field, at);
    pen.clearRect(0, 0, field.width, field.height);
    for (let j = 0; j < field.rows; j++)
      for (let i = 0; i < field.columns; i++) {
        const symbol = field.symbol(i, j, at, loose);
        if (!symbol) continue;
        const q = j * field.columns + i;
        pen.globalAlpha = 0.3 + 0.7 * field.strength[q];
        pen.fillStyle = colours[field.colour[q]];
        pen.fillText(symbol, (i + 0.5) * CELL.width, (j + 0.5) * CELL.height);
      }
  }

  function step(now: number) {
    frame = requestAnimationFrame(step);
    if (now - last < FRAME_MS) return;
    // Time only passes while it's on screen, so nothing is missed in between.
    t += Math.min(100, now - last) / 1000;
    last = now;
    draw();
    if (t >= picture.rests) stop();
    if (once && t > 1) played.add(once);
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
  }
  function go() {
    if (frame || !seen || !field) return;
    if (isStill() || t >= picture.rests) return draw();
    last = performance.now();
    frame = requestAnimationFrame(step);
  }

  /** The canvas's own size and the page's own colours. */
  function look() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!pen || !width || !height) return;
    if (field?.width !== width || field.height !== height) {
      const sharp = Math.min(3, devicePixelRatio || 1);
      canvas.width = width * sharp;
      canvas.height = height * sharp;
      pen.scale(sharp, sharp);
      pen.font = '600 10px ui-monospace, SFMono-Regular, Menlo, "DejaVu Sans Mono", monospace';
      pen.textAlign = "center";
      pen.textBaseline = "middle";
      field = new Field(width, height);
    }
    const style = getComputedStyle(canvas);
    colours = Object.fromEntries(Object.entries(TOKENS).map(([name, token]) => [name, `hsl(${style.getPropertyValue(token)})`])) as typeof colours;
    if (isStill()) stop();
    draw();
    go();
  }

  const size = new ResizeObserver(look);
  const view = new IntersectionObserver(
    ([entry]) => {
      seen = entry.isIntersecting;
      if (seen) go();
      else stop();
    },
    // Not before enough of it shows to be worth watching.
    { threshold: 0.3 },
  );
  // Another palette, light or dark, or motion turned off, here or on the device.
  const page = new MutationObserver(look);
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  size.observe(canvas);
  view.observe(canvas);
  page.observe(document.documentElement, { attributes: true });
  calm.addEventListener("change", look);

  return {
    /** The same picture made from something else, going on from where it is. */
    change(next: Art) {
      const same = art.kind === "thinking" && next.kind === "thinking";
      art = next;
      if (same) return;
      picture = make();
      t = 0;
      go();
    },
    end() {
      stop();
      size.disconnect();
      view.disconnect();
      page.disconnect();
      calm.removeEventListener("change", look);
    },
  };
}
