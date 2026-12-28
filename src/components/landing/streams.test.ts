import { describe, expect, it } from "vitest";
import { GLYPH_ALPHA, GLYPHS, HUES, INK, ringAt, ringOfColours, Streams } from "./streams";

const [BODY, ASK, MIND, MONEY] = [[226, 86, 29], [180, 69, 145], [100, 90, 230], [31, 158, 84]] as [number, number, number][];
const layout = {
  width: 390,
  height: 800,
  cell: { width: 7, height: 12 },
  header: { left: 0, top: 0, right: 390, bottom: 57 },
  clear: [
    { left: 20, top: 420, right: 300, bottom: 560 },
  ],
  mark: { left: 20, top: 80, right: 370, bottom: 390 },
};
const at = (streams: Streams, x: number, y: number) => Math.floor(y / 12) * streams.columns + Math.floor(x / 7);

describe("the ring of colours", () => {
  const ring = ringOfColours(BODY, ASK, MIND, MONEY);

  it("holds the logo's own four colours, a quarter apart", () => {
    [BODY, ASK, MIND, MONEY].forEach((colour, i) => {
      ring[(i * HUES) / 4].forEach((v, k) => expect(Math.abs(v - colour[k])).toBeLessThanOrEqual(2));
    });
  });

  it("never goes through grey, or jumps", () => {
    ring.forEach((rgb, i) => {
      expect(Math.max(...rgb) - Math.min(...rgb), `colour ${i}`).toBeGreaterThan(70);
      const next = ring[(i + 1) % HUES];
      expect(Math.hypot(...rgb.map((v, k) => v - next[k])), `colour ${i}`).toBeLessThan(60);
    });
  });

  it("has Body above the logo, Ask to the left, Mind and Money below", () => {
    expect(ringAt(-Math.PI / 2)).toBeCloseTo(0);
    expect(ringAt(-Math.PI / 2 - Math.PI / 3)).toBeCloseTo(0.25);
    expect(ringAt(Math.PI / 2 + Math.PI / 3)).toBeCloseTo(0.5);
    expect(ringAt(Math.PI / 2 - Math.PI / 3)).toBeCloseTo(0.75);
  });
});

describe("the streams", () => {
  const streams = new Streams(layout);
  streams.frame(5);

  it("stay out of the words", () => {
    for (let y = 424; y < 560; y += 6) for (let x = 24; x < 300; x += 5) expect(streams.glyph[at(streams, x, y)]).toBe(0);
  });

  it("end at the logo, which stands still", () => {
    const logo = [...streams.glyph].filter((glyph, q) => glyph && streams.hue[q] === INK).length;
    expect(logo).toBeGreaterThan(80);
    const before = streams.glyph.slice();
    streams.frame(9);
    const moved = before.filter((glyph, q) => glyph !== streams.glyph[q]).length;
    expect(moved).toBeGreaterThan(50);
    expect([...before].every((glyph, q) => streams.hue[q] !== INK || glyph === streams.glyph[q])).toBe(true);
  });

  it("change few enough cells between two frames to draw only those", () => {
    streams.frame(5);
    const before = streams.glyph.slice();
    streams.frame(5.05);
    expect(before.filter((glyph, q) => glyph !== streams.glyph[q]).length / before.length).toBeLessThan(0.12);
  });

  it("only draw symbols there is a picture of", () => {
    for (const loose of [1, 0.5]) for (let q = 0; q < streams.glyph.length; q++) expect(streams.settling(q, 1.3, loose)).toBeLessThanOrEqual(GLYPHS.length);
    expect(GLYPH_ALPHA.every((alpha) => alpha > 0 && alpha <= 1)).toBe(true);
  });

  it("carry words inwards, and never over the page's own", () => {
    const path = streams.path(-1.75, 38)!;
    const away = (step: number) => Math.hypot(path(step)[0] - 195, path(step)[1] - 250);
    expect(away(0)).toBeGreaterThan(away(1) + 20);
    expect(streams.path(-1.75, 180)).toBeNull();
    expect(streams.fits(100, 500, 30)).toBe(false);
  });
});
