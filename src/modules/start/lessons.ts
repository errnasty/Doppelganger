/**
 * The tour, as data. The spotlight (components/coach.tsx) plays it on the real
 * screens, and scripts/tour-shots.mjs photographs the same steps for the
 * pictures. So this file imports nothing: the script reads it as it is.
 *
 * A tag has six words at most. If a step needs more, the picture is wrong.
 */
export const LESSON_IDS = ["tabs", "skill", "check-in", "note", "ask", "search", "look", "run", "review", "money"] as const;
export type LessonId = (typeof LESSON_IDS)[number];

export type LessonStep = {
  /** What to ring: the first of these that can be seen. */
  find: string[];
  tag: string;
  /** The screen it's on, as a pattern for the path. */
  at: string;
  /** What moves the tour on: a tap on it, something typed in it, or only having seen it. */
  by: "tap" | "type" | "see";
  /** Moves on as soon as this can be seen, however it came about. */
  until?: string[];
  /** On this kind of screen only. */
  only?: "phone" | "wide";
  /** The tag keeps clear of all of this, not just of what's ringed. */
  clear?: string;
  /** Passed over where it isn't there, such as a tab that is off. */
  optional?: boolean;
};

export type Lesson = {
  /** Under its picture. Three words at most. */
  label: string;
  start: string;
  steps: LessonStep[];
  /** The pictures: which steps, counted from 0, each one shows. The first is also the card's. */
  shots: number[][];
  /** Taken instead when its first step isn't there to ring. */
  instead?: LessonId;
};

const HOME = "^/home$";
const tab = (id: string, tag: string): LessonStep => ({
  find: [`nav[aria-label="Tabs"] a[data-tab="${id}"]`, `nav [data-tab="${id}"] a`],
  tag,
  at: ".",
  by: "tap",
  optional: true,
});
const tour = (name: string) => `[data-tour="${name}"]`;

export const LESSONS: Record<LessonId, Lesson> = {
  tabs: {
    label: "Look around",
    start: "/home",
    steps: [
      tab("body", "Tap for workouts"),
      tab("mind", "Tap for reading"),
      tab("money", "Tap for money"),
      tab("ask", "Tap for questions"),
      tab("home", "Tap for you"),
    ],
    shots: [[0, 1, 2, 3, 4]],
  },
  skill: {
    label: "Add a skill",
    start: "/home/skills/new",
    steps: [
      { find: [`${tour("skill-name")} input`], tag: "Type a skill", at: "^/home/skills/new$", by: "type" },
      { find: [tour("skill-save")], tag: "Tap Add skill", at: "^/home/skills/new$", by: "tap" },
      { find: [tour("level")], tag: "Hours raise its level", at: "^/home/skills/", by: "see" },
    ],
    shots: [[0]],
  },
  "check-in": {
    label: "Log practice",
    start: "/home",
    steps: [
      { find: [tour("check-in")], tag: "Tap Check in", at: HOME, by: "tap" },
      { find: [tour("skill-row")], tag: "Tap a skill", at: "^/home/check-in$", by: "tap", until: [tour("minutes")] },
      { find: [tour("minutes")], tag: "Pick your time", at: "^/home/check-in$", by: "tap" },
      { find: [tour("confirm")], tag: "Tap Confirm", at: "^/home/check-in$", by: "tap" },
      { find: [tour("levels")], tag: "Watch it grow", at: HOME, by: "see" },
    ],
    shots: [[0], [1, 2], [3], [4]],
    instead: "skill",
  },
  note: {
    label: "Write a note",
    start: "/directory",
    steps: [
      { find: ['nav[aria-label="Tabs"] button[aria-label="New note"]', 'main [title="New note"]'], tag: "Tap for a note", at: "^/directory", by: "tap" },
      { find: [`[role="dialog"] ${tour("note")}`, "main .cm-content"], tag: "Write anything", at: ".", by: "type" },
      { find: [tour("note-save")], tag: "Tap Save", at: ".", by: "tap", only: "phone" },
    ],
    shots: [[0], [1, 2]],
  },
  ask: {
    label: "Ask anything",
    start: "/ask",
    steps: [
      { find: [tour("question")], tag: "Type a question", at: "^/ask", by: "type", until: [tour("answer")] },
      { find: [tour("send")], tag: "Tap to send", at: "^/ask", by: "tap", until: [tour("answer")], clear: tour("composer") },
      { find: [tour("answer")], tag: "Your answer", at: "^/ask", by: "see" },
    ],
    shots: [[0, 1], [2]],
  },
  search: {
    label: "Find anything",
    start: "/home",
    steps: [
      { find: [tour("search")], tag: "Tap Search", at: ".", by: "tap", until: [tour("search-box")] },
      { find: [tour("search-box")], tag: "Type a few letters", at: ".", by: "type" },
      { find: [tour("search-found")], tag: "Tap a result", at: ".", by: "tap" },
    ],
    shots: [[0], [1, 2]],
  },
  look: {
    label: "Pick your look",
    start: "/home",
    steps: [
      { find: [tour("account")], tag: "Tap your account", at: ".", by: "tap", until: [tour("settings"), '[role="menuitem"]::Settings'] },
      { find: [tour("settings"), '[role="menuitem"]::Settings'], tag: "Tap Settings", at: ".", by: "tap" },
      { find: [tour("looks")], tag: "Tap one you like", at: "^/settings$", by: "tap" },
    ],
    shots: [[0], [1], [2]],
  },
  run: {
    label: "Open a workout",
    start: "/body/activities",
    steps: [
      { find: ['main a[href^="/body/activities/"]:not([href$="upload"])'], tag: "Tap a workout", at: "^/body/activities$", by: "tap" },
      { find: [tour("workout")], tag: "Route, pace, heart rate", at: "^/body/activities", by: "see" },
    ],
    shots: [[0]],
  },
  review: {
    label: "Try flashcards",
    start: "/study?tab=review",
    steps: [
      { find: [tour("show-answer")], tag: "Tap Show answer", at: "^/(study|review)", by: "tap", until: [tour("grades")] },
      { find: [tour("grades")], tag: "How well? Tap one", at: "^/(study|review)", by: "tap" },
    ],
    shots: [[0]],
  },
  money: {
    label: "Follow your money",
    start: "/money",
    steps: [
      { find: [tour("show-amounts")], tag: "Tap to show amounts", at: "^/money$", by: "tap" },
      { find: ['nav[aria-label="Main"] a[href="/money/transactions"]', `${tour("sections")} [role="radio"]:nth-of-type(2)`], tag: "Tap Payments", at: "^/money", by: "tap" },
      { find: [tour("payments")], tag: "Every payment, sorted", at: "^/money/transactions", by: "see" },
    ],
    shots: [[0]],
  },
};

export const isLesson = (id: unknown): id is LessonId => LESSON_IDS.includes(id as LessonId);
/** What the Guide shows: what anyone can do on their first day. */
export const GUIDE_LESSONS: LessonId[] = ["tabs", "check-in", "note", "ask", "search", "look"];
/** What's worth trying in the sample, where there is something to open. */
export const SAMPLE_LESSONS: LessonId[] = ["tabs", "run", "review", "money", "search", "look"];

/**
 * The first of these that can be seen. `selector::Words` is the one with just
 * those words, for menus that take no marker of their own.
 */
export function locate(find: string[]): HTMLElement | null {
  for (const each of find) {
    const [selector, words] = each.split("::");
    for (const el of document.querySelectorAll<HTMLElement>(selector)) {
      if ((!words || el.textContent?.trim() === words) && el.getClientRects().length > 0) return el;
    }
  }
  return null;
}
