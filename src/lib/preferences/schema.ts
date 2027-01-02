/**
 * Everything about the app that a person can shape, in one validated object.
 *
 * It lives in two places: this browser (so it's there before the first paint)
 * and the account (user_settings.settings.preferences, so it follows the person
 * to another device). The newer of the two wins. See docs/customization.md.
 *
 * Every field falls back on its own, so an old, newer or damaged record never
 * costs more than the one value it got wrong. The few checks this takes are
 * written out here instead of using Zod, since every page loads this file.
 */
export const PREFERENCES_VERSION = 2;

/** Brings a section saved by an earlier version up to date. Before 2, Georgia was what everybody started with. */
const upgraded = (section: string, values: Record<string, unknown>, version: unknown) =>
  section === "reading" && !(Number(version) >= 2) && values.font === "georgia" ? { ...values, font: undefined } : values;

export const MODES = ["system", "light", "dark"] as const;
export const PALETTES = ["parchment", "mono", "ocean", "forest", "soft-beach", "purple90s", "bright-power"] as const;
export const DENSITIES = ["compact", "comfortable", "spacious"] as const;
export const CORNERS = ["square", "soft", "rounded", "round"] as const;
export const SURFACES = ["outlined", "filled", "raised"] as const;
export const UI_FONTS = ["dm-sans", "system", "atkinson"] as const;
export const HEADING_FONTS = ["source-serif", "match"] as const;
export const READING_FONTS = ["source-serif", "georgia", "crimson", "lora", "dmsans", "atkinson"] as const;
export const PAPERS = ["theme", "sepia"] as const;

export const TAB_IDS = ["home", "body", "mind", "money", "ask"] as const;
/** Everything Home can show, in its usual order. */
export const HOME_SECTIONS = [
  "double", "suggestion", "shortcuts", "today", "brief", "daily", "return", "movers", "allocation", "skills", "budgets", "reading", "tasks", "activities",
] as const;
/** The ones that aren't on Home until someone adds them. */
export const HOME_EXTRAS = ["shortcuts", "brief", "return", "movers", "allocation", "budgets", "reading", "tasks", "activities"] as const satisfies readonly (typeof HOME_SECTIONS)[number][];
/** As many shortcuts as fit in two rows on a phone. */
export const MOST_SHORTCUTS = 8;

export type Mode = (typeof MODES)[number];
export type PaletteId = (typeof PALETTES)[number];
export type TabId = (typeof TAB_IDS)[number];
export type HomeSectionId = (typeof HOME_SECTIONS)[number];

/** The least and most each number may be, and how far one press moves it. */
export const RANGES = {
  textSize: { min: 85, max: 130, step: 5 },
  readingSize: { min: 80, max: 150, step: 5 },
  readingLeading: { min: 80, max: 130, step: 5 },
  sidebarWidth: { min: 200, max: 360, step: 10 },
} as const;

type Field<T> = (value: unknown) => T;

const oneOf =
  <const T extends readonly string[]>(ids: T, fallback: T[number]): Field<T[number]> =>
  (v) =>
    ids.includes(v as string) ? (v as T[number]) : fallback;
const within =
  ({ min, max }: { min: number; max: number }, fallback: number): Field<number> =>
  (v) =>
    typeof v === "number" && Number.isFinite(v) ? Math.round(Math.min(max, Math.max(min, v))) : fallback;
const flag =
  (fallback: boolean): Field<boolean> =>
  (v) =>
    typeof v === "boolean" ? v : fallback;
const isShort = (v: unknown): v is string => typeof v === "string" && v.length <= 80;
const object = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

/**
 * The known ids in the order given. One the list doesn't mention yet, such as a
 * tab added since, goes behind the one it usually follows.
 */
export const orderOf =
  <T extends string>(all: readonly T[]): Field<T[]> =>
  (v) => {
    const order = [...new Set(Array.isArray(v) ? v.filter((id): id is T => all.includes(id as T)) : [])];
    all.forEach((id, i) => {
      if (order.includes(id)) return;
      const before = all.slice(0, i).findLast((x) => order.includes(x));
      order.splice(before === undefined ? order.length : order.indexOf(before) + 1, 0, id);
    });
    return order;
  };
const someOf =
  <T extends string>(all: readonly T[]): Field<T[]> =>
  (v) =>
    Array.isArray(v) ? all.filter((id) => v.includes(id)) : [];

/** Short texts such as addresses, each once. */
const texts =
  (most: number, fallback: readonly string[] = []): Field<string[]> =>
  (v) =>
    Array.isArray(v) ? [...new Set(v.filter(isShort))].slice(0, most) : [...fallback];

const SCHEMA = {
  appearance: {
    mode: oneOf(MODES, "system"),
    palette: oneOf(PALETTES, "parchment"),
    /** A colour of one's own, as #rrggbb, in place of the palette's accent. */
    accent: ((v) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : null)) as Field<string | null>,
    /** Body, Mind, Money and Ask each in their own colour, instead of all in the accent. */
    tabColours: flag(true),
    highContrast: flag(false),
    density: oneOf(DENSITIES, "comfortable"),
    corners: oneOf(CORNERS, "rounded"),
    surface: oneOf(SURFACES, "outlined"),
    reduceMotion: flag(false),
    /** Pictures and hidden amounts made of symbols (components/symbols). */
    symbolArt: flag(true),
    textSize: within(RANGES.textSize, 100),
    uiFont: oneOf(UI_FONTS, "dm-sans"),
    headingFont: oneOf(HEADING_FONTS, "source-serif"),
  },
  reading: {
    font: oneOf(READING_FONTS, "source-serif"),
    size: within(RANGES.readingSize, 100),
    leading: within(RANGES.readingLeading, 100),
    paper: oneOf(PAPERS, "theme"),
    markReadOnScroll: flag(false),
    /** Articles on the same news as one row, with who else ran it. */
    groupStories: flag(true),
  },
  layout: {
    /** The screen the app opens on: an address from START_SCREENS (components/shell/menu.ts). */
    start: ((v) => (isShort(v) && v.startsWith("/") ? v : "/home")) as Field<string>,
    tabOrder: orderOf(TAB_IDS),
    /** Home always stays, so there is always somewhere to go. */
    hiddenTabs: ((v) => someOf(TAB_IDS)(v).filter((id) => id !== "home")) as Field<TabId[]>,
    /** Addresses of screens left out of the menus. They still open from a link or a search. */
    hiddenScreens: texts(40),
    tabLabels: flag(true),
    sidebarCollapsed: flag(false),
    sidebarWidth: within(RANGES.sidebarWidth, 240),
    compactLists: flag(false),
    listExcerpts: flag(true),
    listImages: flag(true),
    listTags: flag(true),
    /** A world index beside the return, in Money → Invest. */
    worldIndex: flag(true),
  },
  home: {
    order: orderOf(HOME_SECTIONS),
    /** Of what starts on Home. The rest shows only once it's in `added`. Read both through home.ts. */
    hidden: someOf(HOME_SECTIONS),
    added: someOf(HOME_EXTRAS) as Field<HomeSectionId[]>,
    /** Ids from HOME_SHORTCUTS (components/shell/home-shortcuts.ts), in order. */
    shortcuts: texts(MOST_SHORTCUTS, ["workout", "note", "payment", "ask"]),
  },
  shortcuts: {
    /** Only what differs from the defaults: an action's id and its keys, or "" for none. */
    keys: ((v) =>
      Object.fromEntries(Object.entries(object(v)).filter(([id, keys]) => isShort(id) && isShort(keys)).slice(0, 80))) as Field<
      Record<string, string>
    >,
  },
};

export type Preferences = {
  [S in keyof typeof SCHEMA]: { [F in keyof (typeof SCHEMA)[S]]: (typeof SCHEMA)[S][F] extends Field<infer T> ? T : never };
};
export type SectionId = keyof Preferences;
export const SECTION_IDS = Object.keys(SCHEMA) as SectionId[];

/** Any value at all, turned into complete, valid preferences. `version` is the one that saved it. */
export function parsePreferences(value: unknown, version: unknown = PREFERENCES_VERSION): Preferences {
  const given = object(value);
  return Object.fromEntries(
    Object.entries(SCHEMA).map(([section, fields]) => {
      const values = upgraded(section, object(given[section]), version);
      return [section, Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, (field as Field<unknown>)(values[name])]))];
    }),
  ) as Preferences;
}

export const DEFAULTS: Preferences = parsePreferences({});

/** Preferences and when they were last changed: what's stored, here and in the account. */
export type PreferencesRecord = { version: number; updatedAt: number; preferences: Preferences };

export function parseRecord(value: unknown): PreferencesRecord | null {
  const { version, updatedAt, preferences } = object(value);
  if (typeof updatedAt !== "number" || !Number.isFinite(updatedAt) || updatedAt < 0) return null;
  if (!preferences || typeof preferences !== "object") return null;
  return { version: PREFERENCES_VERSION, updatedAt, preferences: parsePreferences(preferences, version) };
}

export function samePreferences(a: Preferences, b: Preferences): boolean {
  return JSON.stringify(parsePreferences(a)) === JSON.stringify(parsePreferences(b));
}

/**
 * Two sets of changes to the same preferences, together: what `mine` changed
 * since `base`, over `theirs`. Where both changed one, `mineWins` decides.
 */
export function mergePreferences(base: Preferences, mine: Preferences, theirs: Preferences, mineWins: boolean): Preferences {
  const differs = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);
  const merge = (section: SectionId) => {
    const [was, here, there] = [base, mine, theirs].map((all) => all[section] as Record<string, unknown>);
    return Object.fromEntries(
      Object.keys(here).map((name) => {
        const keepsMine = differs(here[name], was[name]) && (mineWins || !differs(there[name], was[name]));
        return [name, keepsMine ? here[name] : there[name]];
      }),
    );
  };
  return parsePreferences(Object.fromEntries(SECTION_IDS.map((section) => [section, merge(section)])));
}

/** A record with the account's as this browser last knew it, so that only what changed since counts as a change. */
export type PreferencesEdit = PreferencesRecord & { base?: PreferencesRecord };

export function parseEdit(value: unknown): PreferencesEdit | null {
  const record = parseRecord(value);
  const base = parseRecord(object(value).base);
  return record && base ? { ...record, base } : record;
}
