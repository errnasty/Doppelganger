import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { userHash } from "./keys";
import { DEFAULTS, type PreferencesRecord } from "./schema";

const storage = new Map<string, string>();
const put = vi.fn();
const putOn = vi.fn();
let store: typeof import("./store");

beforeEach(async () => {
  vi.useFakeTimers({ now: 1_000_000 });
  vi.resetModules();
  storage.clear();
  put.mockReset();
  putOn.mockReset();
  put.mockImplementation(async (_url: string, init: { body: string }) => Response.json({ record: JSON.parse(init.body) }));
  vi.stubGlobal("window", {});
  vi.stubGlobal("fetch", put);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("document", {
    documentElement: { setAttribute: putOn, removeAttribute() {}, style: { setProperty() {}, removeProperty() {} }, classList: { add() {}, remove() {} } },
  });
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => void storage.set(k, v),
    removeItem: (k: string) => void storage.delete(k),
  });
  store = await import("./store");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const here = (user: string): PreferencesRecord => JSON.parse(storage.get(`app.preferences.v1.u_${userHash(user)}`)!);
const sent = () => put.mock.calls.map((c) => JSON.parse(c[1].body) as PreferencesRecord);

it("fades into new colours, and into nothing else", () => {
  const fades = () => putOn.mock.calls.filter(([name]) => name === "data-fading").length;
  store.attachAccount("ada", null);
  store.setPreferences("appearance", { textSize: 110 });
  expect(fades()).toBe(0);
  store.setPreferences("appearance", { mode: "dark" });
  store.setPreferences("appearance", { palette: "forest" });
  expect(fades()).toBe(2);
});

it("keeps a change here at once and in the account soon after, once for many", async () => {
  store.attachAccount("ada", null);
  expect(put).not.toHaveBeenCalled();
  for (const textSize of [105, 110, 115]) store.setPreferences("appearance", { textSize });
  expect(here("ada").preferences.appearance.textSize).toBe(115);
  expect(store.readSync()).toBe("saving");
  await vi.advanceTimersByTimeAsync(600);
  expect(sent().map((r) => r.preferences.appearance.textSize)).toEqual([115]);
  expect(store.readSync()).toBe("saved");
});

it("says so when the account can't be reached, and the change stays", async () => {
  store.attachAccount("ada", null);
  put.mockRejectedValue(new Error("offline"));
  store.setPreferences("appearance", { palette: "ocean" });
  await vi.advanceTimersByTimeAsync(600);
  expect(store.readSync()).toBe("offline");
  expect(store.readPreferences().appearance.palette).toBe("ocean");
});

it("takes what another device saved later", async () => {
  store.attachAccount("ada", null);
  const theirs = { version: 1, updatedAt: 9_000_000, preferences: { ...DEFAULTS, appearance: { ...DEFAULTS.appearance, palette: "forest" } } };
  put.mockImplementation(async () => Response.json({ record: theirs }));
  store.setPreferences("appearance", { palette: "ocean" });
  await vi.advanceTimersByTimeAsync(600);
  expect(store.readPreferences().appearance.palette).toBe("forest");
});

it("resets one section or all of them, and can put them back", () => {
  store.setPreferences("appearance", { palette: "ocean" });
  store.setPreferences("layout", { sidebarWidth: 300 });
  const before = store.readPreferences();
  store.resetPreferences("appearance");
  expect(store.readPreferences()).toMatchObject({ appearance: DEFAULTS.appearance, layout: { sidebarWidth: 300 } });
  store.resetPreferences();
  expect(store.readPreferences()).toEqual(DEFAULTS);
  store.replacePreferences(before);
  expect(store.readPreferences()).toEqual(before);
});

it("keeps two people on one browser apart", () => {
  store.attachAccount("ada", null);
  store.setPreferences("appearance", { palette: "ocean" });
  store.detachAccount();
  store.attachAccount("bob", null);
  expect(store.readPreferences().appearance.palette).toBe("parchment");
  store.detachAccount();
  store.attachAccount("ada", null);
  expect(store.readPreferences().appearance.palette).toBe("ocean");
});
