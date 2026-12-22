import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { activeScreen, sectionFor, tabFor, TABS, visibleTabs } from "./nav";

describe("navigation", () => {
  it("has the four tabs, in order", () => {
    expect(TABS.map((t) => t.label)).toEqual(["Home", "Body", "Mind", "Money"]);
  });

  it("hides unfinished tabs unless asked", () => {
    expect(visibleTabs(false).map((t) => t.id)).toEqual(["home", "mind"]);
    expect(visibleTabs(true)).toHaveLength(4);
  });

  it("puts every Mind page in Mind", () => {
    for (const p of ["/today", "/feeds", "/directory", "/documents", "/tags", "/ask", "/study", "/search"]) {
      expect(tabFor(p)?.id, p).toBe("mind");
    }
  });

  it("matches whole path segments only", () => {
    expect(tabFor("/homework")).toBeUndefined();
    expect(tabFor("/settings")).toBeUndefined();
  });

  it("tells Trending from Feeds by the sort", () => {
    const read = sectionFor(tabFor("/feeds")!, "/feeds")!;
    expect(activeScreen(read, "/feeds", "trending")?.label).toBe("Trending");
    expect(activeScreen(read, "/feeds", null)?.label).toBe("Feeds");
    expect(activeScreen(read, "/feeds", "oldest")?.label).toBe("Feeds");
    expect(activeScreen(read, "/directory", null)?.label).toBe("Directory");
  });

  it("only links to pages that exist", () => {
    const hrefs = TABS.flatMap((t) => [
      t.href,
      ...(t.sections ?? []).flatMap((s) => [s.href, ...(s.screens ?? []).map((x) => x.href)]),
      ...(t.action ? [t.action.href] : []),
    ]);
    for (const href of hrefs) {
      const page = join(process.cwd(), "src/app/(app)", href.split("?")[0], "page.tsx");
      expect(existsSync(page), href).toBe(true);
    }
  });
});
