import type { LucideIcon } from "lucide-react";
import {
  Brain,
  Dumbbell,
  FileText,
  GraduationCap,
  House,
  Library,
  MessageCircle,
  Rss,
  Sparkles,
  Tag,
  TrendingUp,
  Wallet,
} from "lucide-react";

export type TabId = "home" | "body" | "mind" | "money";

export type Screen = { label: string; href: string; icon: LucideIcon };

/** A choice in a tab's segmented control. `match` lists every path it owns. */
export type Section = Screen & { id: string; match: string[]; screens?: Screen[] };

export type Tab = Screen & {
  id: TabId;
  match: string[];
  sections?: Section[];
  /** The tab's one main action, shown as the floating button on phones. */
  action?: Screen;
};

/** The whole navigation, in tab-bar order. */
export const TABS: Tab[] = [
  { id: "home", label: "Home", href: "/home", icon: House, match: ["/home"] },
  { id: "body", label: "Body", href: "/body", icon: Dumbbell, match: ["/body"] },
  {
    id: "mind",
    label: "Mind",
    href: "/today",
    icon: Brain,
    match: ["/search"],
    sections: [
      { id: "today", label: "Today", href: "/today", icon: Sparkles, match: ["/today"] },
      {
        id: "read",
        label: "Read",
        href: "/feeds",
        icon: Rss,
        match: ["/feeds", "/directory", "/documents", "/tags"],
        screens: [
          { label: "Feeds", href: "/feeds", icon: Rss },
          { label: "Trending", href: "/feeds?view=all&sort=trending", icon: TrendingUp },
          { label: "Directory", href: "/directory", icon: Library },
          { label: "Documents", href: "/documents", icon: FileText },
          { label: "Tags", href: "/tags", icon: Tag },
        ],
      },
      { id: "ask", label: "Ask", href: "/ask", icon: MessageCircle, match: ["/ask"] },
      {
        id: "study",
        label: "Study",
        href: "/study",
        icon: GraduationCap,
        match: ["/study", "/review", "/tasks"],
      },
    ],
    action: { label: "Ask a question", href: "/ask", icon: MessageCircle },
  },
  { id: "money", label: "Money", href: "/money", icon: Wallet, match: ["/money"] },
];

/** Tabs that exist but aren't built yet. */
const UNFINISHED: TabId[] = ["body", "money"];

/** Unfinished tabs are left out unless `showUnfinished` (SHOW_UNFINISHED_TABS). */
export function visibleTabs(showUnfinished: boolean): Tab[] {
  return showUnfinished ? TABS : TABS.filter((t) => !UNFINISHED.includes(t.id));
}

const owns = (paths: string[], pathname: string) =>
  paths.some((p) => pathname === p || pathname.startsWith(`${p}/`));

export function sectionFor(tab: Tab, pathname: string): Section | undefined {
  return tab.sections?.find((s) => owns(s.match, pathname));
}

/** The tab a path belongs to; undefined for Settings, the Guide and the like. */
export function tabFor(pathname: string): Tab | undefined {
  return TABS.find((t) => owns(t.match, pathname) || sectionFor(t, pathname));
}

/** The active screen inside a section. Trending is Feeds with a sort applied. */
export function activeScreen(
  section: Section,
  pathname: string,
  sort: string | null,
): Screen | undefined {
  const matches = section.screens?.filter((s) => owns([s.href.split("?")[0]], pathname));
  return matches?.find((s) => s.href.includes(`sort=${sort}`)) ?? matches?.[0];
}
