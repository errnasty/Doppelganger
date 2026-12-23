import { describe, expect, it } from "vitest";
import { searchSettings, settingCommands } from "@/components/shell/setting-commands";
import { DEFAULTS, parsePreferences, samePreferences } from "@/lib/preferences/schema";
import { moved } from "./moved";
import { findSettings } from "./catalog";

describe("finding a setting", () => {
  it("by its name, its section or another word for it", () => {
    expect(findSettings("dark")).toContain("mode");
    expect(findSettings("font size")).toContain("text-size");
    expect(findSettings("hotkeys")).toEqual(["keys"]);
    expect(findSettings("export")).toContain("file");
    expect(findSettings("  ")).toEqual([]);
    expect(findSettings("zebra")).toEqual([]);
  });
});

describe("settings in the search window", () => {
  const all = settingCommands(DEFAULTS, []);

  it("each change something, unless it's how things are already", () => {
    expect(new Set(all.map((c) => c.id)).size).toBe(all.length);
    for (const c of all) {
      const next = parsePreferences({ ...DEFAULTS, [c.section]: { ...DEFAULTS[c.section], ...c.patch } });
      expect(samePreferences(next, DEFAULTS), c.id).toBe(c.isOn);
    }
  });

  it("start with the ones named in the search", () => {
    const { commands, places } = searchSettings("dark", DEFAULTS, []);
    expect(commands.map((c) => c.label)).toContain("Switch to dark");
    expect(commands[0].label.toLowerCase()).toContain("dark");
    expect(places.map((p) => p.id)).toContain("mode");
    expect(searchSettings("d", DEFAULTS, []).commands).toEqual([]);
  });

  it("leave out tabs this server doesn't have", () => {
    expect(settingCommands(DEFAULTS, ["body"]).some((c) => c.id === "hiddenTabs:body")).toBe(false);
  });
});

it("moves one thing in an order", () => {
  expect(moved(["a", "b", "c"], "a", 2)).toEqual(["b", "c", "a"]);
  expect(moved(["a", "b", "c"], "c", 0)).toEqual(["c", "a", "b"]);
});
