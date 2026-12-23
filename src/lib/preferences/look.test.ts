import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { BOOT, bootAccount, withLook } from "./boot";
import { userHash } from "./keys";
import { applyLook, lookOf } from "./look";
import { ACCENTS, LOOKS, matchesLook } from "./options";
import { DEFAULTS, parsePreferences, type PreferencesRecord } from "./schema";

/** Just enough of <html> to see what was put on it. */
function page() {
  const attributes: Record<string, string> = {};
  const variables: Record<string, string> = {};
  const classes = new Set<string>();
  const style = {
    colorScheme: "",
    setProperty: (k: string, v: string) => void (variables[k] = v),
    removeProperty: (k: string) => void delete variables[k],
  };
  const root = {
    setAttribute: (k: string, v: string) => void (attributes[k] = v),
    style,
    classList: { add: (c: string) => void classes.add(c), remove: (c: string) => void classes.delete(c) },
  };
  return { root, seen: () => ({ attributes, variables, classes: [...classes], scheme: style.colorScheme }) };
}

function run(script: string, storage: Map<string, string>, given = page()) {
  const context: Record<string, unknown> = {
    document: { documentElement: given.root },
    matchMedia: () => ({ matches: true }),
    localStorage: { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v) },
  };
  context.window = context;
  runInNewContext(script, context);
  return given.seen();
}

const mine = parsePreferences({
  appearance: { mode: "dark", palette: "ocean", accent: "#be185d", density: "spacious", corners: "square", textSize: 115 },
  reading: { paper: "sepia", size: 120 },
});
const record = (preferences = mine, updatedAt = 10): PreferencesRecord => ({ version: 1, updatedAt, preferences });

describe("the look before the first paint", () => {
  it("is the same as the one the app applies", () => {
    const app = page();
    applyLook(lookOf(mine), app.root as unknown as HTMLElement);
    const storage = new Map([["app.preferences.v1", JSON.stringify(withLook(record()))]]);
    expect(run(BOOT, storage)).toEqual(app.seen());
    expect(app.seen().classes).toEqual(["dark"]);
  });

  it("follows the device, and the old colours, before there is a record", () => {
    const seen = run(BOOT, new Map([["app.palette.v1", "forest"]]));
    expect(seen).toMatchObject({ attributes: { "data-palette": "forest" }, classes: ["dark"], scheme: "dark" });
  });

  it("survives a damaged record", () => {
    expect(run(BOOT, new Map([["app.preferences.v1", "{"]])).classes).toEqual(["dark"]);
  });

  it("takes the account's record only when it's newer", () => {
    const key = `app.preferences.v1.u_${userHash("ada")}`;
    const both = (here: PreferencesRecord | null, account: PreferencesRecord | null) => {
      const storage = new Map(here ? [[key, JSON.stringify(withLook(here))]] : []);
      return run(`${BOOT};${bootAccount("ada", account)}`, storage).attributes["data-palette"];
    };
    const forest = parsePreferences({ appearance: { palette: "forest" } });
    expect(both(null, record())).toBe("ocean");
    expect(both(record(forest, 20), record())).toBe("forest");
    expect(both(record(forest, 5), record())).toBe("ocean");
    expect(both(record(forest, 5), null)).toBe("forest");
  });

  it("can't be broken out of", () => {
    const nasty = parsePreferences({ layout: { start: "/</script><script>alert(1)</script>" } });
    expect(bootAccount("ada", record(nasty))).not.toContain("</script>");
  });
});

it("every ready-made look is valid, and only the first is how the app starts", () => {
  for (const { look } of LOOKS) expect(parsePreferences({ appearance: look }).appearance).toMatchObject(look);
  expect(LOOKS.filter((l) => matchesLook(DEFAULTS.appearance, l.look))).toEqual([LOOKS[0]]);
  for (const { hex } of ACCENTS) expect(parsePreferences({ appearance: { accent: hex } }).appearance.accent).toBe(hex);
});
