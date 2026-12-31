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

/** What is ticked by doing it: a lesson of the tour, a visit or an opened window. Most are read from the data as well. */
export const TICKED_BY_DOING = ["tabs", "skill", "check-in", "note", "ask", "search", "look", "run", "review", "money", "install"] as const;
export type Tick = (typeof TICKED_BY_DOING)[number];
export const isTick = (id: unknown): id is Tick => TICKED_BY_DOING.includes(id as Tick);

/** Six words at most: the screen shows the rest. */
export const HINTS = {
  "check-in": "Looks right? Just tap Confirm",
  brief: "Tap a number for its article",
  feeds: "Save the ones worth keeping",
  directory: "Open one to make flashcards",
  study: "Harder cards come back sooner",
  payments: "Tap one to sort it",
  looks: "Pick one, change it anytime",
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
export function tickFor(path: string): "run" | "money" | null {
  if (/^\/body\/activities\/[^/]+$/.test(path) && path !== "/body/activities/upload") return "run";
  if (path === "/money" || path.startsWith("/money/transactions")) return "money";
  return null;
}
