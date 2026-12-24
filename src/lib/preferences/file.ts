import { parsePreferences, PREFERENCES_VERSION, type Preferences } from "./schema";

/** Settings as a file someone can keep, share or edit by hand. */
export function toFile(preferences: Preferences): string {
  return JSON.stringify({ app: "doppelganger", kind: "preferences", version: PREFERENCES_VERSION, preferences }, null, 2);
}

/** Reads one back. Anything it doesn't know, or that isn't valid, falls back to the default. */
export function fromFile(text: string): Preferences {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    throw new Error("That file isn't a settings file.");
  }
  const { app, kind, version, preferences } = (file ?? {}) as Record<string, unknown>;
  if (app !== "doppelganger" || kind !== "preferences" || !preferences) throw new Error("That file isn't a settings file.");
  if (typeof version === "number" && version > PREFERENCES_VERSION) {
    throw new Error("That file is from a newer version of the app. Reload the page, then try again.");
  }
  return parsePreferences(preferences, version);
}
