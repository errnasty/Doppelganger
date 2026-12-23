import { isConnectionLost } from "@/lib/ui/severed";
import { newCode, redact } from "./describe";
import { VERSION } from "./version";

// Things browsers raise that aren't faults in the app.
const NOISE = /ResizeObserver loop|AbortError|aborted|^Script error\.?$|NEXT_(REDIRECT|NOT_FOUND)|NEXT_HTTP_ERROR/i;
/** The server had begun to answer, so what was asked may well be done. */
const CUT_SHORT = /network error|connection closed|network connection was lost/i;
/** What Next sends instead of a server error's own words. */
const MASKED = /Server Components render|omitted in production/i;
/** Nobody is signed in on these, so there is no list to file a problem in. */
const SIGNED_OUT = /^\/(login|signup|forgot-password|reset-password)?$/;
const MAX_PER_PAGE = 20;
const recent = new Map<string, string>();

const textOf = (err: unknown) => (err instanceof Error ? err.message : String(err));
const digestOf = (err: unknown) => {
  const digest = err instanceof Error ? (err as Error & { digest?: unknown }).digest : null;
  return typeof digest === "string" && /^\w{1,40}$/.test(digest) ? digest : null;
};

/** What the server wrote down about its own failure. */
export type Known = { message: string; detail: string | null };

/**
 * Sends a problem to Settings > Problems and returns its code, or null for noise.
 * `onKnown` gets the server's own account when the failure happened there.
 */
export function reportFromBrowser(place: string, err: unknown, onKnown?: (known: Known) => void): string | null {
  const text = textOf(err);
  if (NOISE.test(text) || isConnectionLost(text) || SIGNED_OUT.test(location.pathname)) return null;
  // The same thing again is the same problem.
  const digest = digestOf(err);
  const known = recent.get(digest ?? text);
  if (known && !onKnown) return known;
  const code = digest ?? newCode();
  if (recent.size >= MAX_PER_PAGE) return code;
  recent.set(digest ?? text, code);
  const stack = err instanceof Error ? err.stack?.split("\n").slice(0, 8).join("\n") : null;
  fetch("/api/problems", {
    method: "POST",
    keepalive: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      code,
      place,
      message: redact(MASKED.test(text) ? "A page or action failed on the server." : text).slice(0, 500),
      detail: stack ? redact(stack).slice(0, 4000) : null,
      screen: location.pathname.slice(0, 200),
    }),
  })
    .then(async (res) => {
      if (onKnown && res.status === 200) onKnown((await res.json()) as Known);
    })
    .catch(() => {});
  return code;
}

/** Why a call failed, in words, and the code it was filed under (null when there's nothing to look up). */
export function explain(place: string, err: unknown): { reason: string; code: string | null } {
  const text = textOf(err).trim();
  if (CUT_SHORT.test(text)) {
    return { reason: "The connection dropped before the answer arrived. Check if it went through before trying again.", code: null };
  }
  if (isConnectionLost(text) || !navigator.onLine) {
    return { reason: "The server can't be reached. Check your connection and try again.", code: null };
  }
  if (/Server Action/.test(text)) {
    return { reason: "The app was updated since this page opened. Reload it and try again.", code: null };
  }
  // The server filed it and put the code in its message.
  if (/\bReference \w+/.test(text)) return { reason: text, code: null };
  const code = reportFromBrowser(place, err);
  const reason = MASKED.test(text) ? "Something went wrong on the server." : text ? text.replace(/[.\s]+$/, "") + "." : "";
  return { reason, code };
}

/** The same as one sentence, for a message beside a form. */
export function explainFailure(place: string, err: unknown): string {
  const { reason, code } = explain(place, err);
  return [reason || "Something went wrong.", code && `Reference ${code}.`].filter(Boolean).join(" ");
}

export type Details = { code: string; at: Date; place: string; message: string; detail: string | null; screen: string | null; version: string };

/** One problem as text to paste into a message or a chat. */
export const detailsText = (d: Details) =>
  [
    `Problem ${d.code}, ${d.at.toISOString()}`,
    `${d.place}: ${d.message}`,
    `Screen: ${d.screen ?? "none"}, version ${d.version}`,
    d.detail,
  ]
    .filter(Boolean)
    .join("\n");

/** The same for an error on the screen in front of someone. */
export const detailsHere = (place: string, err: Error, code: string, known: Known | null) =>
  detailsText({
    code,
    at: new Date(),
    place,
    message: known?.message ?? redact(plainMessage(err.message)),
    detail: `${known?.detail ?? redact(err.stack ?? "").split("\n").slice(0, 8).join("\n")}\n${navigator.userAgent}`,
    screen: location.pathname,
    version: VERSION,
  });

const plainMessage = (text: string) => (MASKED.test(text) ? "Something went wrong on the server." : text);
