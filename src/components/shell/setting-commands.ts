import { TABS, type TabId } from "@/components/shell/nav";
import { findSettings, hrefOf, SECTIONS, SETTINGS, type SettingId } from "@/components/settings/catalog";
import {
  CORNER_CHOICES,
  DENSITY_CHOICES,
  HEADING_FONT_CHOICES,
  HOME_CHOICES,
  LOOKS,
  matchesLook,
  MODE_CHOICES,
  PALETTE_CHOICES,
  PAPER_CHOICES,
  READING_FONT_CHOICES,
  SURFACE_CHOICES,
  UI_FONT_CHOICES,
} from "@/lib/preferences/options";
import { isOnHome, putOnHome } from "@/lib/preferences/home";
import { homeChoices } from "./home-shortcuts";
import { RANGES, type Mode, type Preferences, type SectionId } from "@/lib/preferences/schema";

/** One thing the search window can change on the spot. */
export type SettingCommand = {
  id: string;
  label: string;
  words: string;
  /** It's how things are now. */
  isOn: boolean;
  section: SectionId;
  /** What it changes the section by. */
  patch: Record<string, unknown>;
};

const MODE_LABELS: Record<Mode, string> = { system: "Follow the device's light or dark", light: "Switch to light", dark: "Switch to dark" };

/** Everything that can be changed from the search window, given how things are now. */
export function settingCommands(now: Preferences, unavailable: readonly TabId[]): SettingCommand[] {
  const { appearance, reading, layout, home } = now;

  const pick = <S extends "appearance" | "reading">(section: S, field: keyof Preferences[S] & string, setting: SettingId, choices: { id: string; label: string }[]) =>
    choices.map(
      (c): SettingCommand => ({
        id: `${field}:${c.id}`,
        label: `${SETTINGS[setting].title}: ${c.label}`,
        words: SETTINGS[setting].words,
        isOn: now[section][field] === c.id,
        section,
        patch: { [field]: c.id },
      }),
    );

  const flip = <S extends "appearance" | "reading" | "layout">(section: S, field: keyof Preferences[S] & string, setting: SettingId, label?: string): SettingCommand => {
    const on = now[section][field] === true;
    return {
      id: field,
      label: `${on ? "Turn off" : "Turn on"}: ${label ?? SETTINGS[setting].title}`,
      words: SETTINGS[setting].words,
      isOn: false,
      section,
      patch: { [field]: !on },
    };
  };

  const step = (section: "appearance" | "reading", field: "textSize" | "size", by: 1 | -1, setting: SettingId): SettingCommand[] => {
    const range = section === "appearance" ? RANGES.textSize : RANGES.readingSize;
    const value = (section === "appearance" ? appearance.textSize : reading.size) + by * range.step;
    if (value > range.max || value < range.min) return [];
    const name = SETTINGS[setting].title;
    return [{ id: `${field}:${by}`, label: `${name}: ${by > 0 ? "larger" : "smaller"} (${value}%)`, words: SETTINGS[setting].words, isOn: false, section, patch: { [field]: value } }];
  };

  const show = (section: "layout" | "home", id: string, name: string, on: boolean, patch: SettingCommand["patch"]): SettingCommand => ({
    id: `${section}:${id}`,
    label: `${on ? "Hide" : "Show"} ${name} ${section === "home" ? "on Home" : "in the menu"}`,
    words: "show hide add remove menu navigation tab section widget",
    isOn: false,
    section,
    patch,
  });

  return [
    // "Light or dark: Light" would match a search for either.
    ...pick("appearance", "mode", "mode", MODE_CHOICES).map((c) => ({ ...c, label: MODE_LABELS[c.patch.mode as Mode] })),
    ...LOOKS.map(({ id, label, look }): SettingCommand => ({ id: `look:${id}`, label: `Look: ${label}`, words: SETTINGS.looks.words, isOn: matchesLook(appearance, look), section: "appearance", patch: look })),
    ...pick("appearance", "palette", "palette", PALETTE_CHOICES),
    ...pick("appearance", "density", "density", DENSITY_CHOICES),
    ...pick("appearance", "corners", "corners", CORNER_CHOICES),
    ...pick("appearance", "surface", "surface", SURFACE_CHOICES),
    ...step("appearance", "textSize", 1, "text-size"),
    ...step("appearance", "textSize", -1, "text-size"),
    ...pick("appearance", "uiFont", "ui-font", UI_FONT_CHOICES),
    ...pick("appearance", "headingFont", "heading-font", HEADING_FONT_CHOICES),
    flip("appearance", "tabColours", "tab-colours"),
    flip("appearance", "highContrast", "contrast"),
    flip("appearance", "reduceMotion", "motion"),
    flip("appearance", "symbolArt", "symbol-art"),
    ...pick("reading", "font", "reading-font", READING_FONT_CHOICES),
    ...step("reading", "size", 1, "reading-size"),
    ...step("reading", "size", -1, "reading-size"),
    ...pick("reading", "paper", "paper", PAPER_CHOICES),
    flip("reading", "markReadOnScroll", "mark-read"),
    flip("reading", "groupStories", "group-stories"),
    flip("layout", "worldIndex", "world-index"),
    flip("layout", "sidebarCollapsed", "sidebar"),
    flip("layout", "tabLabels", "tab-labels"),
    flip("layout", "compactLists", "list-compact"),
    flip("layout", "listExcerpts", "list-details", "first lines in article rows"),
    flip("layout", "listImages", "list-details", "pictures in article rows"),
    flip("layout", "listTags", "list-details", "tags in article rows"),
    ...TABS.filter((t) => t.id !== "home" && !unavailable.includes(t.id)).map((t) => {
      const on = !layout.hiddenTabs.includes(t.id);
      return show("layout", t.id, t.label, on, { hiddenTabs: on ? [...layout.hiddenTabs, t.id] : layout.hiddenTabs.filter((x) => x !== t.id) });
    }),
    ...homeChoices(home.order, unavailable).map((id) => {
      const on = isOnHome(home, id);
      return show("home", id, HOME_CHOICES[id].label, on, putOnHome(home, id, !on));
    }),
  ];
}

/** Enough to be useful without burying the screens and notes under them. */
const MOST = 6;

/** What matches a search: things to change now, then where to find the rest in Settings. */
export function searchSettings(query: string, now: Preferences, unavailable: readonly TabId[], owner = true) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (query.trim().length < 2) return { commands: [], places: [] };
  const commands = settingCommands(now, unavailable).filter((c) => {
    const text = `${c.label} ${c.words}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
  // A name that has the words beats one that's only related.
  const named = (c: SettingCommand) => (words.every((w) => c.label.toLowerCase().includes(w)) ? 0 : 1);
  return {
    commands: commands.sort((a, b) => named(a) - named(b)).slice(0, MOST),
    places: findSettings(query)
      .filter((id) => owner ? id !== "shared" : id !== "model" && id !== "people" && id !== "admin")
      .slice(0, 4)
      .map((id) => ({ id, label: SETTINGS[id].title, section: SECTIONS.find((s) => s.id === SETTINGS[id].section)!.label, href: hrefOf(id) })),
  };
}
