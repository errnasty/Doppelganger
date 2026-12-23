import { activeScreen, sectionFor, TABS, type Section, type Tab } from "./nav";
import type { Preferences, TabId } from "@/lib/preferences/schema";

/** Every screen in the menus, with the tab it's under. */
export const MENU_SCREENS = TABS.flatMap((tab) =>
  (tab.sections ?? []).flatMap((s) => (s.screens ?? [s]).map((screen) => ({ tab: tab.id, label: screen.label, href: screen.href, icon: screen.icon }))),
);

/** What the app can open on: any tab, or any screen in the menus. */
export const START_SCREENS = [
  ...TABS.map((t) => ({ tab: t.id, label: t.label, href: t.href })),
  ...MENU_SCREENS.filter((s) => !TABS.some((t) => t.href === s.href)).map((s) => ({
    tab: s.tab,
    label: `${TABS.find((t) => t.id === s.tab)!.label}: ${s.label}`,
    href: s.href,
  })),
];

/** The chosen start, or Home if it's gone or its tab isn't on this server. */
export function startScreen(preferences: Preferences, unavailable: readonly TabId[]): string {
  const found = START_SCREENS.find((s) => s.href === preferences.layout.start);
  return found && !unavailable.includes(found.tab) ? found.href : "/home";
}

type Layout = Preferences["layout"];

/**
 * A tab with only the screens this person kept in its menus. The one they're
 * on stays whatever they chose, so the menu always shows where they are.
 */
export function arrange(tab: Tab, layout: Layout, pathname?: string): Tab {
  if (!tab.sections || !layout.hiddenScreens.length) return tab;
  const here = pathname ? sectionFor(tab, pathname) : undefined;
  const gone = (href: string) => layout.hiddenScreens.includes(href);
  const sections = tab.sections.flatMap((s): Section[] => {
    if (!s.screens) return gone(s.href) && s !== here ? [] : [s];
    const current = s === here ? activeScreen(s, pathname!, null) : undefined;
    const screens = s.screens.filter((x) => !gone(x.href) || x === current);
    if (!screens.length) return [];
    // A section opens on its first screen that's still there.
    return [{ ...s, screens, href: gone(s.href) ? screens[0].href : s.href }];
  });
  // So does a tab: hiding Today makes Body open on the gym log.
  const lands = tab.sections.find((s) => s.href === tab.href);
  const href = lands && gone(tab.href) && sections[0] ? sections[0].href : tab.href;
  return { ...tab, href, sections };
}

/** The tabs in this person's order, without the ones they hid or this server lacks. */
export function menuTabs(layout: Layout, unavailable: readonly TabId[], pathname?: string): Tab[] {
  return layout.tabOrder
    .filter((id) => !layout.hiddenTabs.includes(id) && !unavailable.includes(id))
    .map((id) => arrange(TABS.find((t) => t.id === id)!, layout, pathname));
}
