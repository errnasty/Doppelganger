/**
 * Turns any colour someone picks into an accent that can be read: the same hue
 * and saturation, moved lighter or darker until it has 4.5:1 against every
 * surface the app puts it on. White text on the light one and black text on
 * the dark one then pass as well, since both surfaces lie further out.
 */
type Rgb = [number, number, number];

/** The least favourable surfaces the accent sits on: a tinted panel in light, a hovered row in dark. */
const LIGHT_SURFACE: Rgb = [0.92, 0.92, 0.92];
const DARK_SURFACE: Rgb = [0.18, 0.18, 0.18];
export const MIN_CONTRAST = 4.5;

export function hexToHsl(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => c / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return [0, 0, l * 100];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, Math.min(100, s * 100), l * 100];
}

export function hslToRgb([h, s, l]: readonly [number, number, number]): Rgb {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const channel = (n: number) => {
    const k = (n + h / 30) % 12;
    return l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [channel(0), channel(8), channel(4)];
}

export function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const triplet = ([h, s, l]: readonly number[]) => `${Math.round(h)} ${Math.round(s)}% ${Math.round(l)}%`;

/** The accent for light and for dark mode, written the way globals.css writes colours. */
export function accentFor(hex: string): { light: string; dark: string } {
  const [h, s, l] = hexToHsl(hex).map(Math.round) as [number, number, number];
  const reach = (surface: Rgb, step: 1 | -1) => {
    let at = l;
    const end = step > 0 ? 100 : 0;
    while (at !== end && contrast(hslToRgb([h, s, at]), surface) < MIN_CONTRAST) at += step;
    return triplet([h, s, at]);
  };
  return { light: reach(LIGHT_SURFACE, -1), dark: reach(DARK_SURFACE, 1) };
}
