/** What proxy.ts answers a screen that asks for something after its session has ended. */
export const SIGNED_OUT = "You're signed out. Reload the page to sign in again.";

/** Why the server said no, whether it answered in plain words or as `{ error }`. */
export async function saidIn(res: Response): Promise<string> {
  const text = await res.text().catch(() => "");
  try {
    const { error } = JSON.parse(text) as { error?: unknown };
    if (typeof error === "string" && error) return error;
  } catch {
    // Plain words, then. A whole page isn't an answer.
  }
  return text && !text.trimStart().startsWith("<") ? text : `The server answered ${res.status}. Try again.`;
}
