import type { SectionId } from "@/lib/preferences/schema";

/**
 * Every setting by name: what Settings shows, what its search looks through and
 * what the search window (⌘K) can jump to. Whoever adds a setting adds it here,
 * and it can be found from all three.
 */
export type SettingsSection = SectionId | "assistant" | "notifications" | "account" | "help" | "backup";

export const SECTIONS: { id: SettingsSection; label: string; about: string }[] = [
  { id: "appearance", label: "Appearance", about: "Colours, type, spacing and shape, everywhere in the app." },
  { id: "reading", label: "Reading", about: "Articles, documents, notes, answers and the daily brief." },
  { id: "layout", label: "Layout", about: "What's in the menus, in which order, and how lists look." },
  { id: "home", label: "Home", about: "Add cards and shortcuts, and put them in your order." },
  { id: "shortcuts", label: "Keyboard", about: "Keys for a computer's keyboard." },
  { id: "assistant", label: "Assistant", about: "The AI that writes answers, briefs, flashcards and quizzes." },
  { id: "notifications", label: "Notifications", about: "When the app may tap you on the shoulder." },
  { id: "account", label: "Account", about: "Your name, password and this device." },
  { id: "help", label: "Help", about: "Getting started, the guide and what went wrong." },
  { id: "backup", label: "Backup and reset", about: "Your data and settings as files, or settings back to how they started." },
];

const define = <const T extends Record<string, { section: SettingsSection; title: string; desc?: string; words?: string }>>(all: T) => all;

export const SETTINGS = define({
  looks: { section: "appearance", title: "Looks", desc: "A whole style in one tap. Change any part of it below.", words: "preset theme style design" },
  mode: { section: "appearance", title: "Light or dark", desc: "System follows your device.", words: "theme night mode black" },
  palette: { section: "appearance", title: "Colours", desc: "Each one has a light and a dark side.", words: "palette theme parchment ocean forest beach purple mono" },
  accent: { section: "appearance", title: "Accent", desc: "For Home and Settings, and for every tab when tab colours are off. A shade that's hard to read is adjusted.", words: "brand color colour custom highlight buttons links charts" },
  "tab-colours": { section: "appearance", title: "Tab colours", desc: "Body, Mind, Money and Ask each have their own.", words: "accent color colour body mind money ask orange violet green plum" },
  contrast: { section: "appearance", title: "Higher contrast", desc: "Stronger quiet text and lines.", words: "accessibility readability" },
  density: { section: "appearance", title: "Density", desc: "The space in and between things.", words: "spacing compact comfortable spacious padding" },
  corners: { section: "appearance", title: "Corners", words: "radius rounded square shape" },
  surface: { section: "appearance", title: "Cards", desc: "How a card stands apart from the page.", words: "surface border shadow outlined filled raised" },
  "text-size": { section: "appearance", title: "Text size", desc: "Scales the whole app.", words: "font zoom bigger smaller scale" },
  "ui-font": { section: "appearance", title: "Interface font", desc: "Buttons, labels and lists.", words: "typeface typography atkinson dm sans system" },
  "heading-font": { section: "appearance", title: "Heading font", words: "typeface typography serif title" },
  motion: { section: "appearance", title: "Reduce motion", desc: "No slides, growing charts or opening animation.", words: "animation transition accessibility" },
  "symbol-art": { section: "appearance", title: "Symbol art", desc: "Small pictures made of symbols, on empty screens, runs, new levels and while Ask thinks.", words: "ascii characters drawing picture animation decoration" },

  "reading-font": { section: "reading", title: "Reading font", words: "typeface source serif georgia lora crimson" },
  "reading-size": { section: "reading", title: "Reading size", desc: "On top of the app's text size.", words: "font bigger smaller" },
  "reading-leading": { section: "reading", title: "Line spacing", words: "line height leading" },
  paper: { section: "reading", title: "Paper", desc: "The page behind articles and documents.", words: "sepia background" },
  "group-stories": { section: "reading", title: "Show the same news once", desc: "Articles from different sites on one story share a row. Reading it counts for all of them.", words: "feeds duplicates duplicate group stories sources repeat articles" },
  "mark-read": { section: "reading", title: "Mark read while scrolling", desc: "In the unread list, articles you scroll past count as read.", words: "feeds automatic" },

  start: { section: "layout", title: "Open the app on", desc: "The first screen after signing in or tapping the icon.", words: "default landing view start page" },
  tabs: { section: "layout", title: "Tabs", desc: "Drag to reorder. A hidden tab still opens from search.", words: "navigation menu sidebar order hide show" },
  "tab-labels": { section: "layout", title: "Names under the tabs", desc: "On a phone.", words: "labels icons bottom bar" },
  screens: { section: "layout", title: "Screens in the menus", desc: "Leave out the ones you don't use. They still open from search.", words: "navigation hide show items" },
  sidebar: { section: "layout", title: "Fold the sidebar", desc: "Icons only, on a computer.", words: "collapse narrow rail" },
  "sidebar-width": { section: "layout", title: "Sidebar width", desc: "You can also drag its edge.", words: "resize" },
  "world-index": { section: "layout", title: "World index in Investments", desc: "A second line beside your return.", words: "compare comparison benchmark market portfolio performance msci ftse stocks" },
  "list-compact": { section: "layout", title: "Compact article rows", desc: "One line per article.", words: "feeds list dense" },
  "list-details": { section: "layout", title: "In each article row", desc: "Compact rows leave all of these out.", words: "excerpt image picture thumbnail tags metadata" },

  "home-sections": { section: "home", title: "On Home", desc: "Switch on what you'd like to see, and drag it where you want it.", words: "widgets cards sections blocks add double suggestion today daily brief skills budgets reading tasks activities" },
  "home-shortcuts": { section: "home", title: "Shortcuts on Home", desc: "Up to eight. Choosing one puts them on Home.", words: "widgets buttons quick links launcher icons" },

  keys: { section: "shortcuts", title: "Keyboard shortcuts", desc: "Select one, then press the keys you'd like.", words: "hotkeys keybindings" },

  model: { section: "assistant", title: "AI model", desc: "Writes your answers in Ask, your brief, quizzes, flashcards, summaries and tags.", words: "claude deepseek openrouter" },
  cost: { section: "assistant", title: "AI cost", desc: "What your questions cost, and how long your OpenRouter credit lasts.", words: "money price spend spending credit credits balance top up openrouter tokens usage per question per day bill" },
  memory: { section: "assistant", title: "What Ask remembers", desc: "Facts about you it uses in every conversation. It asks before it keeps one.", words: "memory facts forget delete personal know me" },
  reread: { section: "assistant", title: "Read my library again", desc: "Ask reads new notes and articles by itself. Try this when it can't find something you know is there.", words: "refresh memory index search embeddings" },
  study: { section: "assistant", title: "Flashcards and quizzes", words: "difficulty length count questions cards" },
  usage: { section: "assistant", title: "AI usage today", words: "tokens budget" },

  reminder: { section: "notifications", title: "Messages to your phone", words: "notification push check in nudge evening reminder morning workout result week sunday" },

  people: { section: "account", title: "People who can use the app", desc: "Everyone has their own account and sees only their own data.", words: "allow email invite add friend family user let in access share members" },
  admin: { section: "account", title: "Admin dashboard", desc: "Who uses the app, how setup is going, and what goes wrong.", words: "users people activity errors usage stats owner monitor" },
  profile: { section: "account", title: "Name and interests", words: "change my name edit display call me profile topics trending" },
  password: { section: "account", title: "Password", words: "security change" },
  shared: { section: "account", title: "Seen by the app's owner", desc: "The week you last opened the app, how much of the setup is done, whether your connections work, and how many errors you had.", words: "privacy private who can see owner admin tabs count opt out" },
  "sign-out": { section: "account", title: "Sign out", words: "log out session" },
  delete: { section: "account", title: "Delete account", words: "danger erase data remove" },

  feedback: { section: "help", title: "Feedback", desc: "Report something that's broken, or suggest something new. You can see what became of it.", words: "bug report feature idea suggestion request contact broken" },
  guide: { section: "help", title: "Show me around", desc: "Tap one and it points the way.", words: "getting started tutorial onboarding tour replay reset guide sample demo tips what's new" },
  connections: { section: "help", title: "Connections", desc: "What brings your data in, and when each last worked.", words: "sync status garmin bank alerts ibkr tiger moomoo apple health feeds import health" },
  problems: { section: "help", title: "Problems", words: "errors reference debug" },

  data: { section: "backup", title: "Your data as a file", desc: "What the app keeps about you, as JSON. Passwords and sign-ins to other services are left out.", words: "export download copy backup privacy csv transactions spreadsheet" },
  file: { section: "backup", title: "Settings as a file", desc: "Move them to another account, or keep a copy.", words: "export import json download upload" },
  reset: { section: "backup", title: "Start again", desc: "Every setting about the look, menus, Home and shortcuts. Your data stays.", words: "reset default restore original" },
});

export type SettingId = keyof typeof SETTINGS;
export const SETTING_IDS = Object.keys(SETTINGS) as SettingId[];

export const hrefOf = (id: SettingId) => `/settings?section=${SETTINGS[id].section}&setting=${id}`;

/** The settings with every word of the search somewhere in their name, note or section. */
export function findSettings(query: string): SettingId[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return SETTING_IDS.filter((id) => {
    const s: { section: string; title: string; desc?: string; words?: string } = SETTINGS[id];
    const text = [s.title, s.desc, s.words, SECTIONS.find((x) => x.id === s.section)!.label].join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
  });
}
