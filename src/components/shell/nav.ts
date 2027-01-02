import type { LucideIcon } from "lucide-react";
import {
  BookOpen,
  Brain,
  CalendarCheck,
  ChartColumn,
  ChartLine,
  Dumbbell,
  FileText,
  Gauge,
  GraduationCap,
  HeartPulse,
  House,
  Library,
  ListChecks,
  MessageCircle,
  NotebookPen,
  PiggyBank,
  Plus,
  Rss,
  Sparkles,
  Tag,
  Target,
  TrendingUp,
  Wallet,
  Watch,
} from "lucide-react";
import { TAB_IDS, type TabId } from "@/lib/preferences/schema";

export type { TabId };

/** The front page, for someone who is signed in: "/" alone takes them into the app. */
export const FRONT_PAGE = "/?front";

export type Screen = { label: string; href: string; icon: LucideIcon };

export type Action = { label: string; icon: LucideIcon } & ({ href: string } | { event: string });

/** A choice in a tab's segmented control. `match` lists every path it owns. */
export type Section = Screen & {
  id: string;
  match: string[];
  /** Used where three names must fit across a phone. */
  short?: string;
  screens?: Screen[];
  /** Its list ends with the panel of folders and tags. */
  hasFolders?: true;
};

export type Tab = Screen & {
  id: TabId;
  match: string[];
  sections?: Section[];
  /** The tab's one main action, shown as the floating button on phones: a screen, or an event something listens for. */
  action?: Action;
};

/** The whole navigation, in its usual order. Each person can rearrange it: see menu.ts. */
export const TABS: Tab[] = [
  {
    id: "home",
    label: "Home",
    href: "/home",
    icon: House,
    match: ["/home"],
  },
  {
    id: "body",
    label: "Body",
    href: "/body",
    icon: Dumbbell,
    match: ["/body"],
    sections: [
      { id: "today", label: "Today", href: "/body", icon: HeartPulse, match: ["/body", "/body/stats"] },
      {
        id: "plan",
        label: "Plan",
        href: "/body/plan",
        icon: CalendarCheck,
        match: ["/body/plan", "/body/gym"],
        screens: [
          { label: "Plan", href: "/body/plan", icon: CalendarCheck },
          { label: "Gym log", href: "/body/gym", icon: Dumbbell },
          { label: "Goals", href: "/body/plan/goals", icon: Target },
        ],
      },
      { id: "activities", label: "Activities", short: "Activity", href: "/body/activities", icon: Watch, match: ["/body/activities"] },
      { id: "trends", label: "Trends", href: "/body/trends", icon: TrendingUp, match: ["/body/trends"] },
    ],
    action: { label: "Log a workout", href: "/body/gym/new", icon: Plus },
  },
  {
    id: "mind",
    label: "Mind",
    href: "/today",
    icon: Brain,
    match: ["/search"],
    sections: [
      { id: "today", label: "Today", href: "/today", icon: Sparkles, match: ["/today"] },
      {
        id: "feeds",
        label: "Feeds",
        href: "/feeds",
        icon: Rss,
        match: ["/feeds"],
        screens: [
          { label: "Feeds", href: "/feeds", icon: Rss },
          { label: "Trending", href: "/feeds?view=all&sort=trending", icon: TrendingUp },
        ],
      },
      {
        id: "directory",
        label: "Directory",
        href: "/directory",
        icon: Library,
        match: ["/directory", "/books", "/documents", "/tags", "/share"],
        hasFolders: true,
        screens: [
          { label: "Directory", href: "/directory", icon: Library },
          { label: "Books", href: "/books", icon: BookOpen },
          { label: "Documents", href: "/documents", icon: FileText },
          { label: "Tags", href: "/tags", icon: Tag },
        ],
      },
      {
        id: "study",
        label: "Study",
        href: "/study",
        icon: GraduationCap,
        match: ["/study", "/review", "/tasks"],
      },
    ],
    action: { label: "New note", event: "open-quick-capture", icon: NotebookPen },
  },
  {
    id: "money",
    label: "Money",
    href: "/money",
    icon: Wallet,
    match: ["/money"],
    sections: [
      { id: "overview", label: "Overview", href: "/money", icon: Wallet, match: ["/money"] },
      {
        id: "transactions",
        label: "Payments",
        href: "/money/transactions",
        icon: ListChecks,
        match: ["/money/transactions", "/money/rules", "/money/alerts"],
      },
      {
        id: "insights",
        label: "Insights",
        href: "/money/insights",
        icon: ChartColumn,
        match: ["/money/insights", "/money/budgets", "/money/savings"],
        screens: [
          { label: "Insights", href: "/money/insights", icon: ChartColumn },
          { label: "Budgets", href: "/money/budgets", icon: Gauge },
          { label: "Savings", href: "/money/savings", icon: PiggyBank },
        ],
      },
      {
        id: "investments",
        label: "Investments",
        short: "Invest",
        href: "/money/investments",
        icon: ChartLine,
        match: ["/money/investments"],
      },
    ],
    action: { label: "Add a payment", href: "/money/transactions/new", icon: Plus },
  },
  {
    id: "ask",
    label: "Ask",
    href: "/ask",
    icon: MessageCircle,
    match: ["/ask"],
  },
];

const owns = (paths: string[], pathname: string) =>
  paths.some((p) => pathname === p || pathname.startsWith(`${p}/`));

/** The most specific match wins: /body/gym is under Plan, not Today. */
export function sectionFor(tab: Tab, pathname: string): Section | undefined {
  let best: { section: Section; length: number } | undefined;
  for (const section of tab.sections ?? []) {
    for (const path of section.match) {
      if (owns([path], pathname) && path.length > (best?.length ?? 0)) {
        best = { section, length: path.length };
      }
    }
  }
  return best?.section;
}

/** The tab a path belongs to; undefined for Settings, the Guide and the like. */
export function tabFor(pathname: string): Tab | undefined {
  return TABS.find((t) => owns(t.match, pathname) || sectionFor(t, pathname));
}

/** Screens opened from another one, most specific first: what "Back" goes to. */
const PARENTS: [RegExp, Screen["href"], string][] = [
  [/^\/home\/skills\/(?!new)([^/]+)\/edit$/, "/home/skills/$1", "Skill"],
  [/^\/home\/(?!setup).+/, "/home", "Home"],
  [/^\/body\/(stats\/.+|apple-health)$/, "/body", "Body"],
  [/^\/body\/plan\/chats$/, "/body/plan", "Plan"],
  [/^\/body\/gym\/([^/]+)\/edit$/, "/body/gym/$1", "Workout"],
  [/^\/body\/gym\/.+/, "/body/gym", "Gym log"],
  [/^\/body\/activities\/.+/, "/body/activities", "Activities"],
  [/^\/books\/(?!new)([^/]+)\/edit$/, "/books/$1", "Book"],
  [/^\/books\/.+/, "/books", "Books"],
  [/^\/money\/investments\/.+/, "/money/investments", "Investments"],
  [/^\/money\/(transactions\/.+|rules|alerts)/, "/money/transactions", "Payments"],
  [/^\/money\/(accounts|goals)\/.+/, "/money", "Money"],
  [/^\/settings$/, "/home", "Home"],
  [/^\/settings\/.+/, "/settings", "Settings"],
];

const SCREENS = new Set(TABS.flatMap((t) => [t.href, ...(t.sections ?? []).flatMap((s) => [s.href, ...(s.screens ?? []).map((x) => x.href)])]));

/** Whether a path is one the navigation itself leads to, rather than something opened from there. */
export const isScreen = (pathname: string): boolean => SCREENS.has(pathname);

/** Those of them that are looked at, not worked in: drawing them again disturbs nobody. */
export const isTabScreen = (pathname: string): boolean =>
  isScreen(pathname) && (pathname === "/today" || /^\/(home|body|money)(\/|$)/.test(pathname));

/** Where "Back" leads from a screen, or undefined on a tab's own screens. */
export function parentOf(pathname: string): { href: string; label: string } | undefined {
  for (const [pattern, href, label] of PARENTS) {
    const found = pattern.exec(pathname);
    if (found) return { href: href.replace("$1", found[1] ?? ""), label };
  }
}

/** A screen's place on the phone's navigation, left to right. */
function position(pathname: string, order: readonly TabId[]): number | undefined {
  const tab = tabFor(pathname);
  if (!tab) return undefined;
  const section = sectionFor(tab, pathname);
  return order.indexOf(tab.id) * 10 + (section ? tab.sections!.indexOf(section) : 0);
}

/** Whether a screen is opened from the other one, or from something opened there. */
export const isBelow = (pathname: string, ancestor: string): boolean => {
  const parent = parentOf(pathname);
  return parent !== undefined && (parent.href === ancestor || isBelow(parent.href, ancestor));
};

/** Which way a navigation goes: deeper or rightwards is forward. */
export function directionOf(from: string, to: string, order: readonly TabId[] = TAB_IDS): "forward" | "back" | "none" {
  if (isBelow(to, from)) return "forward";
  if (isBelow(from, to)) return "back";
  const [a, b] = [position(from, order), position(to, order)];
  if (a === undefined || b === undefined || a === b) return "none";
  return b > a ? "forward" : "back";
}

/** The active screen inside a section. Trending is Feeds with a sort applied. */
export function activeScreen(
  section: Section,
  pathname: string,
  sort: string | null,
): Screen | undefined {
  const path = (s: Screen) => s.href.split("?")[0];
  const matches = section.screens?.filter((s) => owns([path(s)], pathname)).sort((a, b) => path(b).length - path(a).length);
  return matches?.find((s) => s.href.includes(`sort=${sort}`)) ?? matches?.[0];
}
