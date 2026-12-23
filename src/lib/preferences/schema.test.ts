import { describe, expect, it } from "vitest";
import { fromFile, toFile } from "./file";
import { fromLegacy } from "./legacy";
import { DEFAULTS, parsePreferences, parseRecord, samePreferences, SECTION_IDS } from "./schema";

describe("preferences", () => {
  it("fall back one value at a time", () => {
    const p = parsePreferences({
      appearance: { palette: "ocean", density: "enormous", textSize: 400, accent: "red", highContrast: "yes" },
      reading: "nonsense",
      extra: 1,
    });
    expect(p.appearance).toEqual({ ...DEFAULTS.appearance, palette: "ocean", textSize: 130 });
    expect(p.reading).toEqual(DEFAULTS.reading);
    expect(Object.keys(p)).toEqual(SECTION_IDS);
  });

  it("keep every tab and section in the order, whatever the list says", () => {
    const p = parsePreferences({ layout: { tabOrder: ["ask", "ask", "old"], hiddenTabs: ["home", "ask"] }, home: { order: ["skills"] } });
    expect(p.layout.tabOrder).toEqual(["ask", "home", "body", "mind", "money"]);
    expect(p.layout.hiddenTabs).toEqual(["ask"]);
    expect(p.home.order[0]).toBe("skills");
    expect(p.home.order).toHaveLength(5);
  });

  it("only take a record that says when it was made", () => {
    expect(parseRecord(null)).toBeNull();
    expect(parseRecord({ preferences: {} })).toBeNull();
    expect(parseRecord({ updatedAt: 5, preferences: { appearance: { mode: "dark" } } })!.preferences.appearance.mode).toBe("dark");
  });

  it("move over from the settings before them", () => {
    const own: Record<string, string> = { "app.palette.v1": "forest", "app.fontScale.v1": "110", "app.reduceMotion.v1": "true", "app.fontFamily.v1": "lora" };
    const shared: Record<string, string> = { theme: "dark", "reader.prefs.v1": '{"fontSize":20,"theme":"sepia"}', "feeds.compact.v1": "1" };
    const p = fromLegacy((k) => own[k] ?? null, (k) => shared[k] ?? null);
    expect(p.appearance).toMatchObject({ palette: "forest", mode: "dark", textSize: 110, reduceMotion: true });
    expect(p.reading).toMatchObject({ font: "lora", size: 110, paper: "sepia" });
    expect(p.layout.compactLists).toBe(true);
    expect(fromLegacy(() => null, () => null)).toEqual(DEFAULTS);
    expect(fromLegacy(() => null, (k) => (k === "reader.prefs.v1" ? "{" : null))).toEqual(DEFAULTS);
  });

  it("come back the same from a file, and other files are refused", () => {
    const mine = parsePreferences({ appearance: { accent: "#AA3366" }, shortcuts: { keys: { search: "mod+j" } } });
    expect(samePreferences(fromFile(toFile(mine)), mine)).toBe(true);
    for (const bad of ["", "[]", "null", '{"preferences":{}}', '{"app":"doppelganger","kind":"preferences"}']) {
      expect(() => fromFile(bad)).toThrow("isn't a settings file");
    }
    expect(() => fromFile('{"app":"doppelganger","kind":"preferences","version":99,"preferences":{}}')).toThrow("newer version");
  });
});
