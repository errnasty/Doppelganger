import "server-only";
import { unstable_rethrow } from "next/navigation";
import { describe, newCode, UNEXPLAINED } from "./describe";
import { addProblem } from "./store";

/** The app's own errors already say what's wrong. A failed query only repeats its SQL. */
function inWords(err: unknown): string | null {
  if (!(err instanceof Error) || !err.message || err.message.startsWith("Failed query")) return null;
  return describe(err).reason === UNEXPLAINED ? err.message.replace(/[.\s]+$/, "") + "." : null;
}

type About = { userId?: string | null; message?: string; code?: string; screen?: string };

/** The same problem within ten minutes keeps its code and is stored once. */
const SAME_FOR_MS = 10 * 60_000;
const recent = new Map<string, { code: string; until: number }>();

/**
 * Records something that went wrong and returns its code at once. The log line
 * starts with the code; the row for Settings > Problems is written behind it,
 * and may be missing when the database itself is what failed.
 */
export function report(place: string, err: unknown, { userId = null, message, code, screen }: About = {}): string {
  const { reason, detail } = describe(err);
  const said = message ?? inWords(err) ?? reason;
  const now = Date.now();
  const key = [userId, place, said, code].join("|");
  const before = recent.get(key);
  const known = before && before.until > now ? before.code : null;
  const filed = known ?? code ?? newCode();
  console.error(`[${filed}] ${place}: ${detail}`);
  if (known) return filed;

  for (const [k, v] of recent) if (v.until <= now) recent.delete(k);
  recent.set(key, { code: filed, until: now + SAME_FOR_MS });
  addProblem(userId, { code: filed, place, message: said, detail, screen }).catch((e) =>
    console.error(`[${filed}] could not be saved: ${describe(e).detail}`),
  );
  return filed;
}

/** The screen an action or a fetch was called from. */
async function screenOf(): Promise<string | undefined> {
  try {
    const { headers } = await import("next/headers");
    return new URL((await headers()).get("referer") ?? "").pathname;
  } catch {
    return undefined;
  }
}

/** Files a failure someone is about to be told about, with the screen they're on. */
export const reportShown = async (place: string, err: unknown, about: About) =>
  report(place, err, { ...about, screen: await screenOf() });

/** Imported when needed: `report` also runs outside requests, where there is no session. */
async function signedInUser(): Promise<string | null> {
  const { getApiUser } = await import("@/lib/auth");
  return getApiUser().then(({ user }) => user?.id ?? null, () => null);
}

/**
 * For a catch that answers with a message: records the error and returns what to
 * tell the person, ending in its code. `couldnt` is the whole first sentence,
 * without its full stop: "Couldn't save this card".
 */
export async function failed(place: string, err: unknown, couldnt: string, userId?: string): Promise<string> {
  unstable_rethrow(err);
  const message = inWords(err) ?? `${couldnt}. ${describe(err).reason}`;
  const who = userId ?? (await signedInUser());
  return `${message} Reference ${await reportShown(place, err, { userId: who, message })}.`;
}

/** For a page that loads in parts and shows what it got: files what's missing as one problem. */
export function reportMissing(place: string, parts: Record<string, PromiseSettledResult<unknown>>, userId: string): string | null {
  const missing = Object.entries(parts).filter(([, r]) => r.status === "rejected");
  if (!missing.length) return null;
  const err = (missing[0][1] as PromiseRejectedResult).reason;
  unstable_rethrow(err);
  const message = `Couldn't load ${missing.map(([name]) => name).join(", ")}. ${inWords(err) ?? describe(err).reason}`;
  return report(place, err, { userId, message });
}
