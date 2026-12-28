import { accentFor } from "./color";
import { type Mode, type Preferences } from "./schema";

/**
 * What the page needs to look right: attributes and variables for <html>. All
 * of it is worked out when a setting changes and stored ready-made, so the
 * script that runs before the first paint only has to copy it across. What each
 * attribute and variable does is in src/app/preferences.css.
 */
export type Look = { mode: Mode; attributes: Record<string, string>; variables: Record<string, string> };

export const FONT_STACKS = {
  ui: {
    "dm-sans": "var(--font-dm-sans), ui-sans-serif, system-ui, sans-serif",
    system: "ui-sans-serif, system-ui, sans-serif",
    atkinson: "var(--font-atkinson), ui-sans-serif, system-ui, sans-serif",
  },
  reading: {
    "source-serif": 'var(--font-source-serif), Georgia, "Times New Roman", serif',
    // Many phones don't have it.
    georgia: 'Georgia, var(--font-source-serif), "Times New Roman", serif',
    crimson: "var(--font-crimson), Georgia, serif",
    lora: "var(--font-lora), Georgia, serif",
    dmsans: "var(--font-dm-sans), system-ui, sans-serif",
    atkinson: "var(--font-atkinson), system-ui, sans-serif",
  },
} as const;

export function lookOf({ appearance, reading }: Preferences): Look {
  const accent = appearance.accent ? accentFor(appearance.accent) : null;
  return {
    mode: appearance.mode,
    attributes: {
      "data-palette": appearance.palette,
      "data-accent": accent ? "custom" : "palette",
      "data-tab-colours": appearance.tabColours ? "each" : "one",
      "data-contrast": appearance.highContrast ? "high" : "standard",
      "data-density": appearance.density,
      "data-corners": appearance.corners,
      "data-surface": appearance.surface,
      "data-reduce-motion": String(appearance.reduceMotion),
      "data-symbols": appearance.symbolArt ? "on" : "off",
      "data-heading-font": appearance.headingFont,
      "data-paper": reading.paper,
    },
    variables: {
      "--app-font-scale": `${appearance.textSize}%`,
      "--app-font-ui": FONT_STACKS.ui[appearance.uiFont],
      "--app-font-body": FONT_STACKS.reading[reading.font],
      "--reading-scale": String(reading.size / 100),
      "--reading-leading": String(reading.leading / 100),
      "--accent-light": accent?.light ?? "",
      "--accent-dark": accent?.dark ?? "",
    },
  };
}

/** Puts a look on the page. An empty variable is taken off. */
export function applyLook(look: Look, root: HTMLElement = document.documentElement) {
  for (const [name, value] of Object.entries(look.attributes)) root.setAttribute(name, value);
  for (const [name, value] of Object.entries(look.variables)) {
    if (value) root.style.setProperty(name, value);
    else root.style.removeProperty(name);
  }
  applyMode(look.mode, root);
}

let fading: ReturnType<typeof setTimeout>;

/** Call before a change of look: its colours then fade into the new ones (globals.css). */
export function fadeColours(root: HTMLElement = document.documentElement) {
  root.setAttribute("data-fading", "");
  clearTimeout(fading);
  // The fade takes 0.2s, once the page has been restyled, which a slow phone needs a moment for.
  fading = setTimeout(() => root.removeAttribute("data-fading"), 500);
}

export const prefersDark = () => matchMedia("(prefers-color-scheme: dark)").matches;

export function resolveMode(mode: Mode): "light" | "dark" {
  return mode === "system" ? (prefersDark() ? "dark" : "light") : mode;
}

function applyMode(mode: Mode, root: HTMLElement = document.documentElement) {
  const now = resolveMode(mode);
  root.classList.remove(now === "dark" ? "light" : "dark");
  root.classList.add(now);
  root.style.colorScheme = now;
}
