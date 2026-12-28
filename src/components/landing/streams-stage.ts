import { ease } from "@/components/symbols/field";
import { isStill } from "@/lib/ui/motion";
import { type Box, GLYPH_ALPHA, GLYPHS, INK, ringOfColours, Streams } from "./streams";

const FRAME_MS = 48;
/** How long the symbols take to settle, in seconds, and the moment shown when nothing may move. */
const [SETTLED, STILL] = [2, 9];
/** Where each word comes from, as an angle from the logo: the side its colour is on. */
const COMES_FROM = [-1.75, -1.2, -2.4, -3, 2.45, 0.5, 1.25];

/** A colour of the page as numbers. The canvas itself reads whatever CSS allows. */
function numbers(pen: CanvasRenderingContext2D, colour: string): [number, number, number] {
  pen.fillStyle = "#000";
  pen.fillStyle = colour;
  const hex = parseInt(String(pen.fillStyle).slice(1), 16);
  return [hex >> 16, (hex >> 8) & 255, hex & 255];
}

/**
 * Draws the streams behind the front page's first screen, `hero`, which has a
 * header. In it, `data-clear` marks what else has to stay readable and
 * `data-mark` where the logo goes. `words` are carried along by the streams.
 */
export function flow(canvas: HTMLCanvasElement, hero: HTMLElement, words: HTMLElement[]) {
  const pen = canvas.getContext("2d");
  let streams: Streams | null = null;
  /** Every symbol in every colour, side by side. */
  let sheet: HTMLCanvasElement | null = null;
  let shown = new Uint8Array(0);
  let [wide, high] = [0, 0];
  let routes: { place: ReturnType<Streams["path"]>; half: number; seen: number }[] = [];
  let [t, last, frame, waiting] = [0, 0, 0, 0];
  let [seen, paused] = [false, false];

  function measure(): { clear: Box[]; header: Box; mark: Box } | null {
    const from = hero.getBoundingClientRect();
    const own = (box: DOMRect): Box => ({ left: box.left - from.left, top: box.top - from.top, right: box.right - from.left, bottom: box.bottom - from.top });
    const [header, mark] = [hero.querySelector("header"), hero.querySelector("[data-mark]")];
    const clear = [...hero.querySelectorAll<HTMLElement>("[data-clear]")].map((el) => {
      if (el.dataset.clear === "all") return own(el.getBoundingClientRect());
      // Only as wide as the words in it.
      const range = document.createRange();
      range.selectNodeContents(el);
      return own(range.getBoundingClientRect());
    });
    return header && mark && { clear, header: own(header.getBoundingClientRect()), mark: own(mark.getBoundingClientRect()) };
  }

  /** The size of the screen, the words' places and the page's own colours. */
  function look() {
    const { clientWidth: width, clientHeight: height } = canvas;
    const places = measure();
    if (!pen || !places || !width || !height) return;
    const sharp = Math.min(3, devicePixelRatio || 1);
    [wide, high] = [Math.round(7 * sharp), Math.round(12 * sharp)];
    canvas.width = Math.round(width * sharp);
    canvas.height = Math.round(height * sharp);
    streams = new Streams({ width, height, cell: { width: wide / sharp, height: high / sharp }, ...places });
    shown = new Uint8Array(streams.glyph.length);
    routes = words.map((word, i) => {
      const half = word.offsetWidth / 2;
      word.style.opacity = "0";
      return { place: streams!.path(COMES_FROM[i % COMES_FROM.length], half), half, seen: 0 };
    });
    colour();
    draw();
    go();
  }

  function colour() {
    if (!pen) return;
    const style = getComputedStyle(canvas);
    const [body, ask, mind, money] = ["body", "ask", "mind", "money"].map((tab) => numbers(pen, `hsl(${style.getPropertyValue(`--logo-${tab}`)})`));
    const colours = [...ringOfColours(body, ask, mind, money).map((rgb) => `rgb(${rgb})`), `hsl(${style.getPropertyValue("--foreground")})`];
    sheet = document.createElement("canvas");
    sheet.width = (INK + 1) * wide;
    sheet.height = GLYPHS.length * high;
    const ink = sheet.getContext("2d")!;
    ink.font = `600 ${high * 0.86}px ui-monospace, SFMono-Regular, Menlo, "DejaVu Sans Mono", monospace`;
    ink.textAlign = "center";
    ink.textBaseline = "middle";
    colours.forEach((fill, h) => {
      ink.fillStyle = fill;
      GLYPHS.forEach((glyph, g) => {
        ink.globalAlpha = GLYPH_ALPHA[g];
        ink.fillText(glyph, (h + 0.5) * wide, (g + 0.5) * high);
      });
    });
  }

  /** Only the cells that changed are drawn again. */
  function draw() {
    if (!pen || !streams || !sheet) return;
    const still = isStill();
    const at = still ? STILL : t;
    const loose = still ? 0 : 1 - ease((t - 0.3) / (SETTLED - 0.3));
    streams.frame(at + 3);
    for (let q = 0; q < shown.length; q++) {
      const glyph = loose ? streams.settling(q, at, loose) : streams.glyph[q];
      if (glyph === shown[q]) continue;
      shown[q] = glyph;
      const [x, y] = [(q % streams.columns) * wide, Math.floor(q / streams.columns) * high];
      pen.clearRect(x, y, wide, high);
      if (glyph) pen.drawImage(sheet, streams.hue[q] * wide, (glyph - 1) * high, wide, high, x, y, wide, high);
    }
    carry(at, still);
  }

  function carry(at: number, still: boolean) {
    const put: { x: number; y: number; half: number }[] = [];
    words.forEach((word, i) => {
      const route = routes[i];
      if (!route?.place || !streams) return;
      const step = ((at + 4) * 0.035 + i * 0.37) % 1;
      const [x, y] = route.place(step);
      const free =
        at > SETTLED &&
        streams.fits(x, y, route.half) &&
        put.every((other) => Math.abs(other.x - x) > other.half + route.half + 8 || Math.abs(other.y - y) > 26);
      const wanted = free ? ease(step / 0.08) * ease((1 - step) / 0.1) : 0;
      route.seen = still ? wanted : route.seen + (wanted - route.seen) * 0.2;
      if (route.seen > 0.02) put.push({ x, y, half: route.half });
      word.style.opacity = route.seen.toFixed(2);
      word.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    });
  }

  function step(now: number) {
    frame = requestAnimationFrame(step);
    if (now - last < FRAME_MS) return;
    // Time only passes while it's on screen.
    t += Math.min(100, now - last) / 1000;
    last = now;
    draw();
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
  }
  function go() {
    if (frame || !seen || paused || !streams || isStill()) return;
    last = performance.now();
    frame = requestAnimationFrame(step);
  }

  const size = new ResizeObserver(() => {
    clearTimeout(waiting);
    waiting = window.setTimeout(look, streams ? 120 : 0);
  });
  const view = new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (seen) go();
    else stop();
  });
  // Another palette, light or dark, or motion turned off, here or on the device.
  const again = () => {
    stop();
    look();
  };
  const page = new MutationObserver(again);
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  size.observe(hero);
  view.observe(hero);
  page.observe(document.documentElement, { attributes: true });
  calm.addEventListener("change", again);
  // The words take up a little more or less room once their font is there.
  let gone = false;
  document.fonts.ready.then(() => gone || look()).catch(() => {});

  return {
    pause(on: boolean) {
      paused = on;
      if (on) stop();
      else go();
    },
    end() {
      gone = true;
      stop();
      clearTimeout(waiting);
      size.disconnect();
      view.disconnect();
      page.disconnect();
      calm.removeEventListener("change", again);
    },
  };
}
