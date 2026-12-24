/**
 * What someone has been shown and has done, for the getting-started guide.
 * Kept in their account, so it holds on every device.
 */
export type StartState = {
  /** Whether the guide and its hints show. Off for whoever was here before it existed. */
  on: boolean;
  /** Steps ticked by doing them, where nothing in the data tells. */
  done: string[];
  /** Hints that were closed. */
  hints: string[];
};

export const NOT_STARTED: StartState = { on: false, done: [], hints: [] };
export const FRESH_START: StartState = { on: true, done: [], hints: [] };

/** Steps that a visit or an opened window ticks; the rest are read from the data. */
export const TICKED_BY_DOING = ["search", "install", "run", "money"] as const;
export type Tick = (typeof TICKED_BY_DOING)[number];
export const isTick = (id: unknown): id is Tick => TICKED_BY_DOING.includes(id as Tick);

export const HINTS = {
  "check-in": "Hours the app could see are already filled in, so most evenings it takes one tap: Confirm.",
  brief: "The small numbers in the brief open the article a line came from.",
  feeds: "Save an article you want to keep. It goes to your Directory, where you can turn it into flashcards.",
  directory: "Open anything here and its menu can sum it up or make flashcards from it.",
  study: "Grade how well you knew each card. The harder it was, the sooner it comes back.",
  payments: "Open a payment to change its category, or swipe it left on a phone. The next one from the same place then files itself.",
  looks: "No need to go through all of this. Pick one of the Looks, and come back when something bothers you.",
} as const;
export type HintId = keyof typeof HINTS;
export const isHint = (id: unknown): id is HintId => typeof id === "string" && Object.hasOwn(HINTS, id);

const strings = (v: unknown, keep: (id: unknown) => boolean) => (Array.isArray(v) ? [...new Set(v)].filter(keep) : []) as string[];

/** Reads what was saved, whatever shape it is in. */
export function parseStart(saved: unknown): StartState {
  if (!saved || typeof saved !== "object") return NOT_STARTED;
  const { on, done, hints } = saved as Record<string, unknown>;
  return { on: on === true, done: strings(done, isTick), hints: strings(hints, isHint) };
}

/** Which step opening this address completes. */
export function tickFor(path: string): Tick | null {
  if (/^\/body\/activities\/[^/]+$/.test(path) && path !== "/body/activities/upload") return "run";
  if (path === "/money" || path.startsWith("/money/transactions")) return "money";
  return null;
}
