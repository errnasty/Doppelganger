import { readFileSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { iconTheme, themedAddress } from "./theme-icons";

describe("themedAddress", () => {
  it("swaps the theme and keeps the rest", () => {
    expect(themedAddress("/icons/tab-light.svg", "dark")).toBe("/icons/tab-dark.svg");
    expect(themedAddress("/icons/touch-180-dark.png?abc", "light")).toBe("/icons/touch-180-light.png?abc");
    expect(themedAddress("/manifest-light.webmanifest", "light")).toBe("/manifest-light.webmanifest");
  });
  it("leaves an address without a theme alone", () => {
    expect(themedAddress("/other.png", "dark")).toBe("/other.png");
  });
});

describe("iconTheme", () => {
  it("follows the theme in a browser", () => {
    expect(iconTheme("dark", false, "light")).toBe("dark");
  });
  it("stays as it was once installed", () => {
    expect(iconTheme("dark", true, "light")).toBe("light");
    expect(iconTheme("dark", true, null)).toBe("dark");
    expect(iconTheme("dark", true, "nonsense")).toBe("dark");
  });
});

describe("the two manifests", () => {
  const [light, dark] = (["light", "dark"] as const).map((t) => JSON.parse(readFileSync(`public/manifest-${t}.webmanifest`, "utf8")));
  it("differ only in colours and icons, so they are one app", () => {
    const plain = ({ icons: _i, background_color: _b, theme_color: _t, shortcuts, ...rest }: Record<string, unknown>) => ({
      ...rest,
      shortcuts: (shortcuts as { name: string; url: string }[]).map(({ name, url }) => ({ name, url })),
    });
    expect(plain(light)).toEqual(plain(dark));
    expect(light.id).toBe("/");
  });
  it("name icons that exist, in their own theme", () => {
    for (const [m, theme] of [[light, "light"], [dark, "dark"]] as const) {
      for (const icon of [...m.icons, ...m.shortcuts.flatMap((s: { icons: { src: string }[] }) => s.icons)]) {
        expect(icon.src).toContain(`-${theme}.png`);
        expect(existsSync(`public${icon.src}`), icon.src).toBe(true);
      }
    }
  });
});
