import { describe, expect, it, vi } from "vitest";
import { Dispatcher, PAIR_MS } from "./dispatch";
import { comboOf, conflictOf, printed, refusal, SHORTCUTS } from "./registry";

const key = (k: string, mods: Partial<KeyboardEvent> = {}) => ({ key: k, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...mods });

describe("key names", () => {
  it("writes presses the way the list does", () => {
    expect(comboOf(key("k", { metaKey: true }))).toBe("mod+k");
    expect(comboOf(key("k", { ctrlKey: true }))).toBe("mod+k");
    expect(comboOf(key("?", { shiftKey: true }))).toBe("?");
    expect(comboOf(key("J", { shiftKey: true }))).toBe("shift+j");
    expect(comboOf(key("J"))).toBe("j"); // caps lock
    expect(comboOf(key("Shift", { shiftKey: true }))).toBeNull();
  });

  it("prints them for people", () => {
    expect(printed("mod+k", "⌘")).toEqual(["⌘K"]);
    expect(printed("mod+k", "Ctrl")).toEqual(["Ctrl K"]);
    expect(printed("g h", "⌘")).toEqual(["G", "H"]);
    expect(printed("shift+j", "⌘")).toEqual(["⇧J"]);
    expect(printed("+", "⌘")).toEqual(["+"]);
  });
});

describe("choosing keys", () => {
  it("starts without a clash or a refused key", () => {
    for (const s of SHORTCUTS) {
      for (const k of s.keys) {
        expect(conflictOf(s.id, k, {}), `${s.id}: ${k}`).toBeUndefined();
        if (s.id !== "search") expect(refusal(k), k).toBeNull();
      }
    }
  });

  it("finds a clash where both would work, a pair's first key included", () => {
    expect(conflictOf("theme", "c", {})?.id).toBe("new-note");
    expect(conflictOf("theme", "g", {})?.id).toBe("go-home");
    expect(conflictOf("theme", "c h", {})?.id).toBe("new-note");
    expect(conflictOf("theme", "j", {})?.id).toBe("list-next");
    expect(conflictOf("list-next", "m", {})).toBeUndefined(); // only while reading
    expect(conflictOf("theme", "c", { "new-note": "" })).toBeUndefined();
  });

  it("refuses what the app or the browser needs", () => {
    for (const k of ["1", "enter", "escape", "space", "arrowup", "mod+w", "mod+c", "g 1"]) expect(refusal(k), k).not.toBeNull();
    for (const k of ["x", "mod+k", "mod+;", "shift+x", "g x"]) expect(refusal(k), k).toBeNull();
  });
});

describe("the dispatcher", () => {
  const setUp = (own = {}) => {
    const d = new Dispatcher(() => own);
    const run = { search: vi.fn(), "go-home": vi.fn(), "go-gym": vi.fn(), "list-next": vi.fn(), "reader-listen": vi.fn(), "key:escape": vi.fn() };
    d.add(run);
    return { d, run };
  };

  it("runs one key, and a pair without also running its second key", () => {
    const { d, run } = setUp();
    expect(d.press(key("j"), false, 0)).toBe(true);
    expect(run["list-next"]).toHaveBeenCalledOnce();
    expect(d.press(key("g"), false, 0)).toBe(false);
    expect(d.press(key("l"), false, 10)).toBe(true);
    expect(run["go-gym"]).toHaveBeenCalledOnce();
    expect(run["reader-listen"]).not.toHaveBeenCalled();
    d.press(key("g"), false, 0);
    d.press(key("l"), false, PAIR_MS + 1);
    expect(run["reader-listen"]).toHaveBeenCalledOnce();
  });

  it("leaves letters alone while typing, but not ⌘K", () => {
    const { d, run } = setUp();
    expect(d.press(key("j"), true, 0)).toBe(false);
    expect(d.press(key("Escape"), true, 0)).toBe(false);
    expect(d.press(key("k", { metaKey: true }), true, 0)).toBe(true);
    expect(run.search).toHaveBeenCalledOnce();
  });

  it("follows someone's own keys", () => {
    const { d, run } = setUp({ "list-next": "x", "go-home": "" });
    d.press(key("j"), false, 0);
    expect(run["list-next"]).not.toHaveBeenCalled();
    d.press(key("x"), false, 0);
    expect(run["list-next"]).toHaveBeenCalledOnce();
    d.press(key("g"), false, 0);
    d.press(key("h"), false, 1);
    expect(run["go-home"]).not.toHaveBeenCalled();
  });

  it("asks the latest screen first, and forgets one that has gone", () => {
    const { d, run } = setUp();
    const mine = vi.fn();
    const remove = d.add({ "key:escape": mine });
    d.press(key("Escape"), false, 0);
    remove();
    d.press(key("Escape"), false, 0);
    expect(mine).toHaveBeenCalledOnce();
    expect(run["key:escape"]).toHaveBeenCalledOnce();
  });
});
