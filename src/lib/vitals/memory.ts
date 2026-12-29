/**
 * What Vitals answered a moment ago, kept in this process for each person apart.
 *
 * Home, Body and their sub-screens ask the same few things, often in the same
 * second: those share one request. And its server sleeps when nobody uses it,
 * so the last answer is there to show while it wakes. Anything this person
 * sends to Vitals forgets all of theirs.
 */

/** An answer this young is used without asking again. */
export const FRESH_MS = 60_000;
/** Older than this, "the last answer" would be yesterday's. */
export const KEEP_MS = 12 * 60 * 60_000;
/** How long a screen waits for Vitals before it goes on without. Awake, it answers in a tenth of this. */
export const PATIENCE_MS = 800;
/** Its server goes to sleep after ten quiet minutes. By then a long wait would most likely be for nothing. */
export const DOZES_MS = 9 * 60_000;
export const ASLEEP_PATIENCE_MS = 250;
/** So soon after a failure, asking again would only be another wait. */
const FAILED_MS = 10_000;
const MAX_PEOPLE = 50;
const MAX_ANSWERS = 40;

type Entry = { data?: unknown; at: number; asking?: Promise<unknown>; failed?: { err: unknown; at: number } };
// Next runs this file more than once in one process: for screens, for server
// actions and for routes. A save in one has to be known to the others.
const shared = globalThis as { vitalsAnswers?: Map<string, Map<string, Entry>>; vitalsHeardAt?: number };
const people = (shared.vitalsAnswers ??= new Map());

function answersOf(userId: string): Map<string, Entry> {
  const known = people.get(userId) ?? new Map<string, Entry>();
  // Last in line to be dropped.
  people.delete(userId);
  people.set(userId, known);
  if (people.size > MAX_PEOPLE) people.delete(people.keys().next().value!);
  return known;
}

/** After anything was sent for this person. An answer still on its way is no longer kept either. */
export const forgetVitals = (userId: string) => void people.delete(userId);

/** Vitals is still waking up, and there is no earlier answer to show. */
export class WakingError extends Error {
  readonly name = "WakingError";
  // By name, because one thrown by another copy of this file counts as well.
  static [Symbol.hasInstance](err: unknown) {
    return (err as Error | null)?.name === "WakingError";
  }
}

type Recalled<T> = { data: T; old: boolean };

/**
 * The answer to `path`: a fresh one if there is one, else whatever `ask` gets.
 * With `patient: false`, one that takes too long gives way to the last answer
 * (`old`), or to a WakingError. The asking goes on and is there next time.
 */
export async function recall<T>(userId: string, path: string, ask: () => Promise<T>, { patient = true } = {}): Promise<Recalled<T>> {
  const answers = answersOf(userId);
  const known = answers.get(path);
  if (known && "data" in known && Date.now() - known.at < FRESH_MS) return { data: known.data as T, old: false };

  const entry: Entry = known ?? { at: 0 };
  const kept = () => "data" in entry && Date.now() - entry.at < KEEP_MS;
  if (!patient && !entry.asking && entry.failed && Date.now() - entry.failed.at < FAILED_MS) {
    if (kept()) return { data: entry.data as T, old: false };
    throw entry.failed.err;
  }
  if (!entry.asking) {
    answers.set(path, entry);
    if (answers.size > MAX_ANSWERS) answers.delete(answers.keys().next().value!);
    entry.asking = ask()
      .then((data) => {
        shared.vitalsHeardAt = Date.now();
        entry.data = data;
        entry.at = Date.now();
        entry.failed = undefined;
        return data;
      })
      .catch((err) => {
        entry.failed = { err, at: Date.now() };
        throw err;
      })
      .finally(() => (entry.asking = undefined));
    // Whoever waits hears of a failure; nobody may be waiting any more.
    entry.asking.catch(() => {});
  }
  const asking = entry.asking as Promise<T>;
  if (patient) return { data: await asking, old: false };

  const patience = Date.now() - (shared.vitalsHeardAt ?? 0) > DOZES_MS ? ASLEEP_PATIENCE_MS : PATIENCE_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<"late">((resolve) => (timer = setTimeout(resolve, patience, "late")));
  const first = await Promise.race([asking.then((data) => ({ data })), late]).finally(() => clearTimeout(timer));
  if (first !== "late") return { data: first.data, old: false };
  if (kept()) return { data: entry.data as T, old: true };
  throw new WakingError("Body's server is waking up.");
}

/** Until everything being asked for this person has been answered, one way or the other. */
export async function whenAnswered(userId: string): Promise<void> {
  await Promise.allSettled([...(people.get(userId)?.values() ?? [])].map((e) => e.asking));
}
