/**
 * Every keyboard shortcut, in one list: the dispatcher, the reference window,
 * Settings and the hints beside buttons all read it. A person's own keys are in
 * preferences.shortcuts.keys and replace the defaults here.
 *
 * Keys are written as one press ("j", "?", "mod+k", "shift+j") or two in a row
 * ("g h"). `mod` is ⌘ on a Mac and Ctrl elsewhere.
 */

/** Where a shortcut works. Two may share keys if they never work at the same time. */
export type ShortcutContext = "global" | "list" | "reader";

export type Shortcut = {
  id: string;
  label: string;
  group: string;
  context: ShortcutContext;
  keys: readonly string[];
  /** The screen it opens. */
  href?: string;
};

const go = <const Id extends string>(id: Id, label: string, letter: string, href: string) =>
  ({ id, label, group: "Go to", context: "global", keys: [`g ${letter}`], href }) as const;

export const SHORTCUTS = [
  { id: "search", label: "Search, or go to a screen", group: "Anywhere", context: "global", keys: ["mod+k"] },
  { id: "new-note", label: "New note", group: "Anywhere", context: "global", keys: ["c"] },
  { id: "shortcuts", label: "Show these shortcuts", group: "Anywhere", context: "global", keys: ["?"] },
  { id: "settings", label: "Open Settings", group: "Anywhere", context: "global", keys: [","] },

  { id: "sidebar", label: "Fold or unfold the sidebar", group: "Look", context: "global", keys: ["["] },
  { id: "theme", label: "Switch between light and dark", group: "Look", context: "global", keys: [] },
  { id: "density", label: "Next density", group: "Look", context: "global", keys: [] },
  { id: "text-larger", label: "Larger text", group: "Look", context: "global", keys: [] },
  { id: "text-smaller", label: "Smaller text", group: "Look", context: "global", keys: [] },

  go("go-home", "Home", "h", "/home"),
  go("go-check-in", "Check in", "i", "/home/check-in"),
  go("go-body", "Body", "b", "/body"),
  go("go-plan", "Training plan", "p", "/body/plan"),
  go("go-gym", "Gym log", "l", "/body/gym"),
  go("go-money", "Money", "m", "/money"),
  go("go-today", "Today's brief", "t", "/today"),
  go("go-ask", "Ask", "a", "/ask"),
  go("go-feeds", "Feeds", "f", "/feeds"),
  go("go-directory", "Directory", "d", "/directory"),
  go("go-study", "Study", "s", "/study"),
  go("go-tags", "Tags", "g", "/tags"),

  { id: "list-next", label: "Next item", group: "Lists", context: "list", keys: ["j"] },
  { id: "list-previous", label: "Previous item", group: "Lists", context: "list", keys: ["k"] },
  { id: "list-search", label: "Search feeds", group: "Lists", context: "list", keys: ["/"] },

  { id: "reader-next", label: "Next article", group: "Reading an article", context: "reader", keys: ["j", "n"] },
  { id: "reader-previous", label: "Previous article", group: "Reading an article", context: "reader", keys: ["k", "p"] },
  { id: "reader-read", label: "Mark read or unread", group: "Reading an article", context: "reader", keys: ["m"] },
  { id: "reader-star", label: "Star", group: "Reading an article", context: "reader", keys: ["s"] },
  { id: "reader-later", label: "Read later", group: "Reading an article", context: "reader", keys: ["b"] },
  { id: "reader-listen", label: "Listen", group: "Reading an article", context: "reader", keys: ["l"] },
  { id: "reader-original", label: "Open the original", group: "Reading an article", context: "reader", keys: ["v", "o"] },
] as const satisfies readonly Shortcut[];

export type ShortcutId = (typeof SHORTCUTS)[number]["id"];

/** Keys that always do the same, shown for reference. */
export const FIXED: { group: string; items: { keys: string; label: string }[] }[] = [
  {
    group: "Reading an article",
    items: [
      { keys: "→", label: "Next article" },
      { keys: "←", label: "Previous article" },
      { keys: "Esc", label: "Close" },
    ],
  },
  {
    group: "Flashcards",
    items: [
      { keys: "Space", label: "Show the answer" },
      { keys: "1", label: "Again" },
      { keys: "2", label: "Hard" },
      { keys: "3", label: "Good" },
      { keys: "4", label: "Easy" },
    ],
  },
];

export type OwnKeys = Record<string, string>;

/** What a shortcut's keys are for this person. None at all is a choice too. */
export function keysFor(shortcut: Shortcut, own: OwnKeys): readonly string[] {
  const chosen = own[shortcut.id];
  if (chosen === undefined) return shortcut.keys;
  return chosen ? [chosen] : [];
}

type Press = Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">;

/** A key press as it's written here, or null for one that can't be a shortcut on its own. */
export function comboOf(e: Press): string | null {
  // Alt types special letters on many keyboards.
  if (e.altKey || ["Shift", "Control", "Meta", "Alt", "CapsLock", "Dead", "Unidentified", "Process"].includes(e.key)) return null;
  const key = e.key === " " ? "space" : e.key.toLowerCase();
  // Shift is part of typing "?", but not of "j".
  const shift = e.shiftKey && (/^\p{L}$/u.test(key) || key.length > 1) ? "shift+" : "";
  return `${e.metaKey || e.ctrlKey ? "mod+" : ""}${shift}${key}`;
}

/** Used by lists, forms, flashcards and the browser's own page controls. */
const TAKEN = /^(shift\+)?(\d|enter|tab|escape|space|backspace|delete|arrow\w+|home|end|page\w+|f\d+)$/;
/** ⌘ or Ctrl with these belongs to the browser: copying, tabs, zoom and so on. */
const BROWSER = "acdfhijlmnopqrstuvwxyz+-=0123456789".split("");

/** Why keys can't be used, in words, or null if they can. */
export function refusal(keys: string): string | null {
  for (const press of keys.split(" ")) {
    const plain = press.replace("mod+", "");
    if (TAKEN.test(plain)) return "The app already uses that key for something that can't change.";
    if (press.startsWith("mod+") && BROWSER.includes(plain.replace("shift+", ""))) return "Your browser uses that one itself.";
  }
  return null;
}

const together = (a: ShortcutContext, b: ShortcutContext) => a === b || a === "global" || b === "global";
/** Equal, or one is the start of the other, which could then never be typed. */
const clash = (a: string, b: string) => a === b || a.startsWith(`${b} `) || b.startsWith(`${a} `);

/** The shortcut that already has these keys where this one works. */
export function conflictOf(id: ShortcutId, keys: string, own: OwnKeys): Shortcut | undefined {
  const mine = SHORTCUTS.find((s) => s.id === id)!;
  return SHORTCUTS.find((s) => s.id !== id && together(s.context, mine.context) && keysFor(s, own).some((k) => clash(k, keys)));
}

const NAMES: Record<string, string> = { space: "Space", escape: "Esc", enter: "Enter" };

/** Keys as people read them: ["⌘K"], ["Ctrl K"] or ["G", "H"]. */
export function printed(keys: string, mod: string): string[] {
  return keys.split(" ").map((press) => {
    const parts = press.split(/\+(?=.)/);
    const key = parts.at(-1)!;
    const name = NAMES[key] ?? (key.length === 1 ? key.toUpperCase() : key);
    const before = parts.slice(0, -1).map((p) => (p === "mod" ? (mod === "⌘" ? "⌘" : `${mod} `) : "⇧"));
    return before.join("") + name;
  });
}
