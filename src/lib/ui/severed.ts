/**
 * What browsers (and React, reading a reply) say when the connection went, not
 * when anything is wrong: it was never made, it dropped part-way, or the page
 * was left while a reply was still arriving.
 */
export const CONNECTION_LOST =
  /failed to fetch|networkerror|network error|load failed|network connection was lost|network request failed|connection closed/i;

export const isConnectionLost = (err: unknown) => CONNECTION_LOST.test(err instanceof Error ? err.message : String(err));

/**
 * True when a request's response was cut off mid-flight — a serverless
 * timeout severing a long AI call, or a dropped connection — while the server
 * almost certainly kept working and will finish the job. Callers should show
 * a "still working" message instead of a false failure.
 *
 * Matches both the Next server-action failure ("An unexpected response was
 * received from the server") and the browser fetch network errors ("Failed to
 * fetch" / "NetworkError…" / "Load failed"). An explicit abort is NOT severed —
 * the user cancelled on purpose.
 */
export function isSeveredResponse(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (err.name === "AbortError") return false;
  return /unexpected response/i.test(err.message) || isConnectionLost(err);
}
