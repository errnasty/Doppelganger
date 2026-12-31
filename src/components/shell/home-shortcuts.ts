import {
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  FileDown,
  Gauge,
  Layers,
  MessageCircle,
  NotebookPen,
  Plus,
  Receipt,
  Upload,
  type LucideIcon,
} from "lucide-react";
import type { HomeSectionId, TabId } from "@/lib/preferences/schema";
import { MENU_SCREENS } from "./menu";

/** Something Home can open in one tap: a screen, or an event something listens for. */
export type HomeShortcut = { id: string; tab: TabId; label: string; icon: LucideIcon } & ({ href: string } | { event: string });

// "Today" and "Overview" say enough inside their tab, but not on Home.
const NAMES: Record<string, string> = { "/body": "Body", "/body/plan": "Training plan", "/body/plan/goals": "Training goals", "/today": "Daily Brief", "/money": "Money", "/feeds?view=all&sort=trending": "Trending" };

const TASKS: HomeShortcut[] = [
  { id: "check-in", tab: "home", label: "Check in", icon: CalendarCheck, href: "/home/check-in" },
  { id: "day", tab: "home", label: "Your day", icon: CalendarDays, href: "/home/day" },
  { id: "week", tab: "home", label: "Your week", icon: CalendarRange, href: "/home/week" },
  { id: "skill", tab: "home", label: "Add a skill", icon: Plus, href: "/home/skills/new" },
  { id: "workout", tab: "body", label: "Log a workout", icon: Plus, href: "/body/gym/new" },
  { id: "upload", tab: "body", label: "Upload activities", icon: Upload, href: "/body/activities/upload" },
  { id: "note", tab: "mind", label: "New note", icon: NotebookPen, event: "open-quick-capture" },
  { id: "cards", tab: "mind", label: "Review cards", icon: Layers, href: "/study?tab=review" },
  { id: "payment", tab: "money", label: "Add a payment", icon: Receipt, href: "/money/transactions/new" },
  { id: "budgets", tab: "money", label: "Budgets", icon: Gauge, href: "/money/budgets" },
  { id: "import", tab: "money", label: "Import payments", icon: FileDown, href: "/money/transactions/import" },
  { id: "ask", tab: "ask", label: "Ask", icon: MessageCircle, href: "/ask" },
];

/** What to do first, then every other screen in the menus. The ids are stored, so they stay as they are. */
export const HOME_SHORTCUTS: HomeShortcut[] = [
  ...TASKS,
  ...MENU_SCREENS.filter((s) => !TASKS.some((t) => "href" in t && t.href === s.href)).map((s) => ({
    id: s.href,
    tab: s.tab,
    label: NAMES[s.href] ?? s.label,
    icon: s.icon,
    href: s.href,
  })),
];

/** What holding a tab offers: the things to do in it, not its screens, which the menu at the top has. */
export const tabShortcuts = (tab: TabId): HomeShortcut[] =>
  HOME_SHORTCUTS.filter((s) => s.tab === tab && s.id !== tab && !s.id.startsWith("/"));

/** The chosen ones, in their order, without any this version or server doesn't have. */
export const homeShortcuts = (ids: readonly string[], unavailable: readonly TabId[]): HomeShortcut[] =>
  ids.flatMap((id) => HOME_SHORTCUTS.find((s) => s.id === id && !unavailable.includes(s.tab)) ?? []);

const NEEDS: Partial<Record<HomeSectionId, TabId>> = { activities: "body" };

/** What this server can put on Home. */
export const homeChoices = (order: readonly HomeSectionId[], unavailable: readonly TabId[]) =>
  order.filter((id) => !unavailable.includes(NEEDS[id] ?? "home"));
