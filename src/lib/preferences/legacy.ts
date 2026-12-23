import { MODE_KEY } from "./keys";
import { parsePreferences, type Preferences } from "./schema";

/** The separate keys settings lived under before the one record, kept only to move them over. */
const OLD_READER_FONTS: Record<string, string> = { Inter: "dmsans", "system-ui": "dmsans" };

/**
 * Preferences from the old keys. `own` reads a key that belonged to the
 * account, `shared` one that belonged to the browser.
 */
export function fromLegacy(own: (key: string) => string | null, shared: (key: string) => string | null): Preferences {
  let reader: { font?: string; fontSize?: number; theme?: string } = {};
  try {
    reader = (JSON.parse(shared("reader.prefs.v1") ?? "null") as typeof reader | null) ?? {};
  } catch {
    // Unreadable: the reader starts afresh.
  }
  const textSize = Number(own("app.fontScale.v1"));
  return parsePreferences({
    appearance: {
      mode: shared(MODE_KEY) ?? undefined,
      palette: own("app.palette.v1") ?? undefined,
      textSize: textSize || undefined,
      reduceMotion: own("app.reduceMotion.v1") === "true",
    },
    reading: {
      font: own("app.fontFamily.v1") ?? OLD_READER_FONTS[reader.font ?? ""],
      // The reader used to count in pixels, from 18.
      size: reader.fontSize ? Math.round((reader.fontSize / 18) * 20) * 5 : undefined,
      paper: reader.theme === "sepia" ? "sepia" : "theme",
      markReadOnScroll: shared("feeds.autoReadOnScroll.v1") === "1",
    },
    layout: { compactLists: shared("feeds.compact.v1") === "1" },
  });
}
