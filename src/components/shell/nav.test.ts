import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULTS, parsePreferences } from "@/lib/preferences/schema";
import { HOME_SHORTCUTS, homeChoices, homeShortcuts } from "./home-shortcuts";
import { arrange, menuTabs, startScreen } from "./menu";
import { activeScreen, directionOf, parentOf, sectionFor, tabFor, TABS, type TabId } from "./nav";

describe("navigation", () => {
  it("has the five tabs, in order", () => {
    expect(TABS.map((t) => t.label)).toEqual(["Home", "Body", "Mind", "Money", "Ask"]);
  });

  it("puts every Mind page in Mind", () => {
    for (const p of ["/today", "/feeds", "/directory", "/documents", "/tags", "/study", "/search"]) {
      expect(tabFor(p)?.id, p).toBe("mind");
    }
    expect(tabFor("/ask")?.id).toBe("ask");
  });

  it("gives a nested path to its most specific section", () => {
    const body = tabFor("/body")!;
    const at = (p: string) => sectionFor(body, p)?.id;
    expect([at("/body"), at("/body/stats/strength"), at("/body/gym/new"), at("/body/activities"), at("/body/trends")]).toEqual([
      "today",
      "today",
      "plan",
      "activities",
      "trends",
    ]);
  });

  it("tells a section's screens apart when one is inside another", () => {
    const plan = sectionFor(tabFor("/body")!, "/body/plan/goals")!;
    const at = (p: string) => activeScreen(plan, p, null)?.label;
    expect([at("/body/plan"), at("/body/plan/goals"), at("/body/gym/abc")]).toEqual(["Plan", "Goals", "Gym log"]);
  });

  it("knows where Back leads", () => {
    const back = (p: string) => parentOf(p)?.href;
    expect(back("/home/skills/abc/edit")).toBe("/home/skills/abc");
    expect(back("/home/skills/new")).toBe("/home");
    expect(back("/home/check-in")).toBe("/home");
    expect(back("/body/stats/strength")).toBe("/body");
    expect(back("/body/gym/new")).toBe("/body/gym");
    expect(back("/body/gym/abc")).toBe("/body/gym");
    expect(back("/body/gym/abc/edit")).toBe("/body/gym/abc");
    expect(back("/body/activities/123")).toBe("/body/activities");
    expect(back("/money/investments/abc_77")).toBe("/money/investments");
    expect(back("/money/rules")).toBe("/money/transactions");
    expect(back("/money/goals/abc")).toBe("/money");
    for (const p of ["/home", "/home/setup", "/body", "/body/plan", "/body/plan/goals", "/body/gym", "/body/activities", "/money/transactions", "/money/insights", "/money/budgets", "/money/savings", "/money/investments", "/feeds"]) {
      expect(back(p), p).toBeUndefined();
    }
  });

  it("knows which way a navigation goes", () => {
    expect(directionOf("/home", "/money")).toBe("forward");
    expect(directionOf("/money", "/body")).toBe("back");
    expect(directionOf("/body", "/body/trends")).toBe("forward");
    expect(directionOf("/home", "/home/skills/abc")).toBe("forward");
    expect(directionOf("/home/skills/abc/edit", "/home")).toBe("back");
    expect(directionOf("/home/skills/abc/edit", "/home/skills/abc")).toBe("back");
    expect(directionOf("/settings", "/home")).toBe("back");
    expect(directionOf("/money", "/settings")).toBe("none");
    expect(directionOf("/money", "/money/budgets")).toBe("forward");
    expect(directionOf("/money/goals/abc", "/money/accounts/abc")).toBe("none");
  });

  it("matches whole path segments only", () => {
    expect(tabFor("/homework")).toBeUndefined();
    expect(tabFor("/settings")).toBeUndefined();
  });

  it("tells Trending from Feeds by the sort", () => {
    const feeds = sectionFor(tabFor("/feeds")!, "/feeds")!;
    expect(activeScreen(feeds, "/feeds", "trending")?.label).toBe("Trending");
    expect(activeScreen(feeds, "/feeds", null)?.label).toBe("Feeds");
    expect(activeScreen(feeds, "/feeds", "oldest")?.label).toBe("Feeds");
  });

  it("keeps the Directory apart from Feeds", () => {
    const at = (path: string) => sectionFor(tabFor(path)!, path)!;
    expect(at("/feeds").screens!.map((s) => s.label)).toEqual(["Feeds", "Trending"]);
    for (const path of ["/directory", "/documents", "/documents/abc", "/tags"]) expect(at(path).id, path).toBe("directory");
    expect(activeScreen(at("/tags"), "/tags", null)?.label).toBe("Tags");
  });

  it("lists budgets and savings under Insights", () => {
    const at = (path: string) => sectionFor(tabFor(path)!, path)!;
    expect(tabFor("/money")!.sections!.map((s) => s.short ?? s.label)).toEqual(["Overview", "Payments", "Insights", "Invest"]);
    for (const [path, label] of [["/money/insights", "Insights"], ["/money/budgets", "Budgets"], ["/money/savings", "Savings"]]) {
      expect(activeScreen(at(path), path, null)?.label).toBe(label);
    }
  });

  it("only links to pages that exist", () => {
    const hrefs = TABS.flatMap((t) => [
      t.href,
      ...(t.sections ?? []).flatMap((s) => [s.href, ...(s.screens ?? []).map((x) => x.href)]),
      ...(t.action && "href" in t.action ? [t.action.href] : []),
    ]).concat(HOME_SHORTCUTS.flatMap((s) => ("href" in s ? [s.href] : [])));
    for (const href of hrefs) {
      const path = join(process.cwd(), "src/app/(app)", href.split("?")[0]);
      const dynamic = join(dirname(path), "[id]");
      expect([path, dynamic].some((p) => existsSync(join(p, "page.tsx"))), href).toBe(true);
    }
  });
});

describe("shortcuts on Home", () => {
  it("have an id and a name of their own", () => {
    expect(new Set(HOME_SHORTCUTS.map((s) => s.id)).size).toBe(HOME_SHORTCUTS.length);
    expect(new Set(HOME_SHORTCUTS.map((s) => s.label)).size).toBe(HOME_SHORTCUTS.length);
  });

  it("follow the person's order, without what's gone or what this server lacks", () => {
    const labels = (ids: string[], unavailable: TabId[] = []) => homeShortcuts(ids, unavailable).map((s) => s.label);
    expect(labels(DEFAULTS.home.shortcuts)).toEqual(["Log a workout", "New note", "Add a payment", "Ask"]);
    expect(labels(["ask", "removed", "workout"], ["body"])).toEqual(["Ask"]);
    expect(homeChoices(DEFAULTS.home.order, ["body"])).not.toContain("activities");
  });
});

describe("each person's menus", () => {
  const layout = (patch: object) => parsePreferences({ layout: patch }).layout;
  const ids = (l: ReturnType<typeof layout>, unavailable: TabId[] = []) => menuTabs(l, unavailable).map((t) => t.id);

  it("follow their order, without what they or the server left out", () => {
    expect(ids(DEFAULTS.layout)).toEqual(["home", "body", "mind", "money", "ask"]);
    expect(ids(DEFAULTS.layout, ["body"])).toEqual(["home", "mind", "money", "ask"]);
    expect(ids(layout({ tabOrder: ["ask", "mind"], hiddenTabs: ["money", "home"] }))).toEqual(["ask", "mind", "home", "body"]);
  });

  it("leave out a screen, and open the tab on the next one", () => {
    const [body] = menuTabs(layout({ hiddenScreens: ["/body"] }), []).filter((t) => t.id === "body");
    expect(body.href).toBe("/body/plan");
    expect(body.sections!.map((s) => s.id)).toEqual(["plan", "activities", "trends"]);
    const [mind] = menuTabs(layout({ hiddenScreens: ["/feeds"] }), []).filter((t) => t.id === "mind");
    expect(mind.sections!.find((s) => s.id === "feeds")!.href).toBe("/feeds?view=all&sort=trending");
  });

  it("still show the screen someone is on", () => {
    const body = tabFor("/body/trends")!;
    expect(arrange(body, layout({ hiddenScreens: ["/body/trends"] }), "/body/trends").sections!.at(-1)!.id).toBe("trends");
  });

  it("open on a screen that exists and that this server has", () => {
    const at = (start: string, unavailable: TabId[] = []) => startScreen(parsePreferences({ layout: { start } }), unavailable);
    expect(at("/today")).toBe("/today");
    expect(at("/body/gym")).toBe("/body/gym");
    expect(at("/body/gym", ["body"])).toBe("/home");
    expect(at("//elsewhere.example")).toBe("/home");
  });

  it("set which way a screen slides in", () => {
    expect(directionOf("/home", "/ask")).toBe("forward");
    expect(directionOf("/home", "/ask", ["ask", "home", "body", "mind", "money"])).toBe("back");
  });
});
