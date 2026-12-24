import { describe, expect, it } from "vitest";
import { fromFile, toFile } from "./file";
import { fromLegacy } from "./legacy";
import { onHome, putOnHome } from "./home";
import { DEFAULTS, HOME_SECTIONS, MOST_SHORTCUTS, parsePreferences, parseRecord, samePreferences, SECTION_IDS, type HomeSectionId } from "./schema";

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

  it("move the old usual reading font to the new one, but keep it when picked since", () => {
    const old = { reading: { font: "georgia" } };
    expect(parsePreferences(old, 1).reading.font).toBe("source-serif");
    expect(parsePreferences(old).reading.font).toBe("georgia");
    expect(parsePreferences({ reading: { font: "lora" } }, 1).reading.font).toBe("lora");
  });

  it("keep every tab and section in the order, whatever the list says", () => {
    const p = parsePreferences({ layout: { tabOrder: ["ask", "ask", "old"], hiddenTabs: ["home", "ask"] }, home: { order: ["skills"] } });
    expect(p.layout.tabOrder).toEqual(["ask", "home", "body", "mind", "money"]);
    expect(p.layout.hiddenTabs).toEqual(["ask"]);
    expect(p.home.order[0]).toBe("skills");
    expect(p.home.order).toHaveLength(HOME_SECTIONS.length);
  });

  it("put what's new since behind what it usually follows, and leave the rest alone", () => {
    const from = (order: string[]) => parsePreferences({ home: { order } }).home.order;
    expect(from(["double", "suggestion", "today", "daily", "skills"])).toEqual(HOME_SECTIONS);
    const mine = from(["skills", "today", "double", "suggestion", "daily"]);
    expect(mine.indexOf("brief")).toBe(mine.indexOf("today") + 1);
    expect(mine.filter((id) => ["skills", "today", "double", "suggestion", "daily"].includes(id))).toEqual(["skills", "today", "double", "suggestion", "daily"]);
  });

  it("add a card to Home and take it off again", () => {
    const start = DEFAULTS.home;
    expect(onHome(start)).toEqual(["double", "suggestion", "today", "daily", "skills"]);
    const put = (home: typeof start, id: HomeSectionId, on: boolean) => parsePreferences({ home: { ...home, ...putOnHome(home, id, on) } }).home;
    const more = put(put(start, "brief", true), "today", false);
    expect(onHome(more)).toEqual(["double", "suggestion", "brief", "daily", "skills"]);
    expect(put(put(more, "brief", false), "today", true)).toEqual(start);
  });

  it("keep shortcuts in their order, once each and no more than fit", () => {
    const of = (shortcuts: unknown) => parsePreferences({ home: { shortcuts } }).home.shortcuts;
    expect(of(["ask", "note", "ask", 5, "x".repeat(200)])).toEqual(["ask", "note"]);
    expect(of([])).toEqual([]);
    expect(of("ask")).toEqual(DEFAULTS.home.shortcuts);
    expect(of(Array.from({ length: 30 }, (_, i) => `s${i}`))).toHaveLength(MOST_SHORTCUTS);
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
