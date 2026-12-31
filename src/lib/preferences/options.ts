import type { HomeSectionId, Mode, PaletteId, Preferences } from "./schema";

/** The choices by name, for Settings, the search window and the tour alike. */
type Choices<T extends string> = { id: T; label: string }[];
type Appearance = Preferences["appearance"];

export const MODE_CHOICES: Choices<Mode> = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "system", label: "System" },
];

export const PALETTE_CHOICES: Choices<PaletteId> = [
  { id: "parchment", label: "Parchment" },
  { id: "mono", label: "Black & white" },
  { id: "ocean", label: "Ocean" },
  { id: "forest", label: "Forest" },
  { id: "soft-beach", label: "Soft Beach" },
  { id: "purple90s", label: "Purple 90's" },
  { id: "bright-power", label: "Bright Power" },
];

export const DENSITY_CHOICES: Choices<Appearance["density"]> = [
  { id: "compact", label: "Compact" },
  { id: "comfortable", label: "Comfortable" },
  { id: "spacious", label: "Spacious" },
];

export const CORNER_CHOICES: Choices<Appearance["corners"]> = [
  { id: "square", label: "Square" },
  { id: "soft", label: "Soft" },
  { id: "rounded", label: "Rounded" },
  { id: "round", label: "Round" },
];

export const SURFACE_CHOICES: Choices<Appearance["surface"]> = [
  { id: "outlined", label: "Outlined" },
  { id: "filled", label: "Filled" },
  { id: "raised", label: "Raised" },
];

export const UI_FONT_CHOICES: Choices<Appearance["uiFont"]> = [
  { id: "dm-sans", label: "DM Sans" },
  { id: "system", label: "Your device's font" },
  { id: "atkinson", label: "Atkinson Hyperlegible" },
];

export const HEADING_FONT_CHOICES: Choices<Appearance["headingFont"]> = [
  { id: "source-serif", label: "Source Serif" },
  { id: "match", label: "Same as the rest" },
];

export const READING_FONT_CHOICES: Choices<Preferences["reading"]["font"]> = [
  { id: "source-serif", label: "Source Serif" },
  { id: "georgia", label: "Georgia" },
  { id: "crimson", label: "Crimson Pro" },
  { id: "lora", label: "Lora" },
  { id: "dmsans", label: "DM Sans" },
  { id: "atkinson", label: "Atkinson Hyperlegible" },
];

export const PAPER_CHOICES: Choices<Preferences["reading"]["paper"]> = [
  { id: "theme", label: "Theme" },
  { id: "sepia", label: "Sepia" },
];

export const HOME_CHOICES: Record<HomeSectionId, { label: string; about: string }> = {
  double: { label: "Your double", about: "Strength, Stamina and Knowledge" },
  suggestion: { label: "Suggestion", about: "One thing worth doing now" },
  shortcuts: { label: "Shortcuts", about: "One tap to the screens you choose below" },
  today: { label: "Today", about: "Readiness, cards due and what’s left to spend" },
  brief: { label: "Daily Brief", about: "Its top story and the next headlines" },
  daily: { label: "Daily result", about: "Investments and spending, day by day" },
  return: { label: "Investment return", about: "Total value and the last 12 months" },
  movers: { label: "Investment movers", about: "What rose and fell the most at the last close" },
  allocation: { label: "Investment allocation", about: "Shares, bonds, cash and the rest" },
  skills: { label: "Next levels", about: "How far each skill is from its next level" },
  budgets: { label: "Budgets", about: "The ones closest to their limit this month" },
  reading: { label: "Pick up reading", about: "What you read last and haven’t finished" },
  tasks: { label: "Tasks", about: "From your notes, the soonest first" },
  activities: { label: "Latest activities", about: "Your last three workouts" },
};

/** Accents to start from. Each is made readable in light and dark (color.ts). */
export const ACCENTS: { hex: string; label: string }[] = [
  { hex: "#c2410c", label: "Rust" },
  { hex: "#b45309", label: "Amber" },
  { hex: "#15803d", label: "Green" },
  { hex: "#0f766e", label: "Teal" },
  { hex: "#1d4ed8", label: "Blue" },
  { hex: "#7c3aed", label: "Violet" },
  { hex: "#be185d", label: "Pink" },
];

/**
 * Whole looks, for one tap. Each sets only what gives it its character, so
 * light or dark, text sizes and reduced motion stay as they were.
 */
type Look = Pick<Appearance, "palette" | "accent" | "tabColours" | "density" | "corners" | "surface" | "uiFont" | "headingFont">;
export const LOOKS: { id: string; label: string; look: Look }[] = [
  {
    id: "classic",
    label: "Classic",
    look: { palette: "parchment", accent: null, tabColours: true, density: "comfortable", corners: "rounded", surface: "outlined", uiFont: "dm-sans", headingFont: "source-serif" },
  },
  {
    id: "desk",
    label: "Desk",
    look: { palette: "ocean", accent: null, tabColours: true, density: "compact", corners: "soft", surface: "outlined", uiFont: "system", headingFont: "match" },
  },
  {
    id: "garden",
    label: "Garden",
    look: { palette: "forest", accent: null, tabColours: true, density: "comfortable", corners: "round", surface: "filled", uiFont: "dm-sans", headingFont: "source-serif" },
  },
  {
    id: "gallery",
    label: "Gallery",
    look: { palette: "mono", accent: null, tabColours: false, density: "spacious", corners: "square", surface: "outlined", uiFont: "dm-sans", headingFont: "match" },
  },
  {
    id: "studio",
    label: "Studio",
    look: { palette: "purple90s", accent: null, tabColours: true, density: "comfortable", corners: "round", surface: "raised", uiFont: "atkinson", headingFont: "match" },
  },
];

export function matchesLook(appearance: Appearance, look: Look): boolean {
  return (Object.keys(look) as (keyof Look)[]).every((k) => appearance[k] === look[k]);
}
