"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FRONT_PAGE, TABS, tabFor, type TabId } from "@/components/shell/nav";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  BookOpen,
  Brain,
  Bug,
  CalendarCheck,
  CalendarDays,
  ChartColumn,
  ChartLine,
  Check,
  CheckSquare,
  Dumbbell,
  FileText,
  Flag,
  FolderTree,
  Gift,
  GraduationCap,
  Hash,
  HeartPulse,
  House,
  Lightbulb,
  Medal,
  ListChecks,
  MessageCircle,
    Newspaper,
  NotebookPen,
  PiggyBank,
  Play,
  Plus,
  Rss,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  Triangle,
  Wallet,
  Watch,
  Target,
} from "lucide-react";
import { Dialog, DialogOverlay, DialogPortal } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { searchSettings } from "@/components/shell/setting-commands";
import { useAllPreferences } from "@/lib/preferences/react";
import { setPreferences } from "@/lib/preferences/store";
import { cn } from "@/lib/utils";
import { isComposing, isEnter } from "@/lib/ui/keys";
import { openFeedback } from "@/lib/feedback/open";
import { startTour } from "@/lib/start/tour";
import { searchEverything } from "@/components/shell/search-actions";
import type { FoundHit } from "@/lib/search/hit";
import type { GlobalSearchHit } from "@/modules/mind/actions/search";

type NavCommand = { label: string; href: string; icon: React.ReactNode; keywords?: string };
type ActionCommand = { label: string; icon: React.ReactNode; keywords?: string; run: (router: { push: (href: string) => void }) => void };

// Non-navigation commands (run an action instead of routing). Quick capture is
// the first so a fresh ⌘K → Enter drops you straight into a new note.
const ACTIONS: ActionCommand[] = [
  {
    label: "New note (quick capture)",
    icon: <NotebookPen className="h-4 w-4" />,
    keywords: "capture quick add note new jot",
    run: () => window.dispatchEvent(new CustomEvent("open-quick-capture")),
  },
  {
    label: "Show me around",
    icon: <Play className="h-4 w-4" />,
    keywords: "tour tutorial walkthrough demo learn how",
    run: () => startTour(),
  },
  {
    label: "Getting started",
    icon: <Sparkles className="h-4 w-4" />,
    keywords: "tutorial onboarding tour help guide getting started",
    run: (router) => router.push("/settings?section=help"),
  },
  {
    label: "What's New",
    icon: <Gift className="h-4 w-4" />,
    keywords: "changelog updates release notes recent changes news",
    run: () => window.dispatchEvent(new CustomEvent("open-whats-new")),
  },
  {
    label: "Report a bug",
    icon: <Bug className="h-4 w-4" />,
    keywords: "feedback problem broken wrong error issue help contact",
    run: () => openFeedback({ kind: "bug" }),
  },
  {
    label: "Suggest a feature",
    icon: <Lightbulb className="h-4 w-4" />,
    keywords: "feedback idea request improve wish contact",
    run: () => openFeedback({ kind: "idea" }),
  },
];

const NONE: TabId[] = [];

const NAV: NavCommand[] = [
  { label: "Home", href: "/home", icon: <House className="h-4 w-4" />, keywords: "character stats strength stamina knowledge double skills" },
  { label: "Check in", href: "/home/check-in", icon: <Check className="h-4 w-4" />, keywords: "log hours skills evening day" },
  { label: "Your day", href: "/home/day", icon: <CalendarDays className="h-4 w-4" />, keywords: "daily review diary journal date history yesterday" },
  { label: "Your week", href: "/home/week", icon: <CalendarDays className="h-4 w-4" />, keywords: "weekly review summary" },
  { label: "Your year", href: "/home/year", icon: <CalendarDays className="h-4 w-4" />, keywords: "yearly review summary" },
  { label: "World rank", href: "/home/rank", icon: <Medal className="h-4 w-4" />, keywords: "ranking bronze silver gold platinum diamond champion legend percentile compare birth year sex" },
  { label: "Add a skill", href: "/home/skills/new", icon: <Plus className="h-4 w-4" />, keywords: "master level new" },
  { label: "Body", href: "/body", icon: <HeartPulse className="h-4 w-4" />, keywords: "garmin readiness sleep recovery health" },
  { label: "Training plan", href: "/body/plan", icon: <CalendarCheck className="h-4 w-4" />, keywords: "workout program coach week gym run schedule ai next session" },
  { label: "Training goals", href: "/body/plan/goals", icon: <Target className="h-4 w-4" />, keywords: "ippt race marathon push-ups sit-ups equipment" },
  { label: "Gym log", href: "/body/gym", icon: <Dumbbell className="h-4 w-4" />, keywords: "workouts weights lifting training" },
  { label: "Log a workout", href: "/body/gym/new", icon: <Plus className="h-4 w-4" />, keywords: "gym weights sets add" },
  { label: "Activities", href: "/body/activities", icon: <Watch className="h-4 w-4" />, keywords: "garmin runs rides swims walks history all" },
  { label: "Upload activities", href: "/body/activities/upload", icon: <Watch className="h-4 w-4" />, keywords: "strava export fit gpx tcx import file" },
  { label: "Apple Health", href: "/body/apple-health", icon: <HeartPulse className="h-4 w-4" />, keywords: "iphone apple watch sleep steps weight import" },
  { label: "Race plan", href: "/body/stats/stamina", icon: <Flag className="h-4 w-4" />, keywords: "goal race day date marathon target running" },
  { label: "Body trends", href: "/body/trends", icon: <TrendingUp className="h-4 w-4" />, keywords: "hrv sleep weight steps fitness charts" },
  { label: "Today's Brief", href: "/today", icon: <Sparkles className="h-4 w-4" />, keywords: "daily brief ai" },
  { label: "Feeds", href: "/feeds", icon: <Rss className="h-4 w-4" />, keywords: "articles rss reader" },
  { label: "Directory", href: "/directory", icon: <FolderTree className="h-4 w-4" />, keywords: "notes docs folders" },
  { label: "Study", href: "/study", icon: <GraduationCap className="h-4 w-4" />, keywords: "learn dashboard stats" },
  { label: "Tasks", href: "/study?tab=tasks", icon: <CheckSquare className="h-4 w-4" />, keywords: "todo checkbox due" },
  { label: "Review", href: "/study?tab=review", icon: <Brain className="h-4 w-4" />, keywords: "flashcards spaced repetition srs" },
  { label: "Calendar", href: "/study?tab=calendar", icon: <GraduationCap className="h-4 w-4" />, keywords: "study plan schedule due" },
  { label: "Ask", href: "/ask", icon: <MessageCircle className="h-4 w-4" />, keywords: "chat question ai about me coach answer" },
  { label: "Search library", href: "/search", icon: <Search className="h-4 w-4" />, keywords: "find full search everything" },
  { label: "Tags", href: "/tags", icon: <Hash className="h-4 w-4" />, keywords: "labels taxonomy" },
  { label: "Money", href: "/money", icon: <Wallet className="h-4 w-4" />, keywords: "net worth spending accounts cash flow finance" },
  { label: "Payments", href: "/money/transactions", icon: <ListChecks className="h-4 w-4" />, keywords: "payments review expenses money" },
  { label: "Insights", href: "/money/insights", icon: <ChartColumn className="h-4 w-4" />, keywords: "spending trends compare week month quarter year places categories regular bills subscriptions money" },
  { label: "Add a payment", href: "/money/transactions/new", icon: <Plus className="h-4 w-4" />, keywords: "expense payment spend money" },
  { label: "Budgets", href: "/money/budgets", icon: <Wallet className="h-4 w-4" />, keywords: "limits categories spending money" },
  { label: "Savings", href: "/money/savings", icon: <PiggyBank className="h-4 w-4" />, keywords: "save cut back spend less keep subscriptions cancel goals money" },
  { label: "Add a savings goal", href: "/money/goals/new", icon: <Plus className="h-4 w-4" />, keywords: "target save up money" },
  { label: "Investments", href: "/money/investments", icon: <ChartLine className="h-4 w-4" />, keywords: "ibkr stocks holdings portfolio money" },
  { label: "Settings", href: "/settings", icon: <Settings className="h-4 w-4" />, keywords: "preferences account" },
  { label: "Guide", href: "/guide", icon: <BookOpen className="h-4 w-4" />, keywords: "help how to docs learn features manual" },
  { label: "Front page", href: FRONT_PAGE, icon: <Triangle className="h-4 w-4" />, keywords: "landing welcome about website" },
];

function hitIcon(kind: GlobalSearchHit["kind"]) {
  const cls = "h-4 w-4 text-muted-foreground";
  if (kind === "article" || kind === "saved_article") return <Newspaper className={cls} />;
  if (kind === "uploaded_document") return <FileText className={cls} />;
  return <NotebookPen className={cls} />;
}

function TabIcon({ tab }: { tab: TabId }) {
  const Icon = TABS.find((t) => t.id === tab)!.icon;
  return <Icon className="h-4 w-4 text-muted-foreground" />;
}

/**
 * App-wide ⌘K command palette. Jumps between sections and searches everything
 * someone has: payments, holdings, workouts and skills, then Mind's library.
 *
 * Mounted lazily by `command-palette.tsx`; `initialOpen` is set when the mount
 * itself was the open signal (the trigger fired before this chunk existed).
 */
export function CommandPaletteImpl({ initialOpen = false, hidden = NONE, owner }: { initialOpen?: boolean; hidden?: TabId[]; owner: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(initialOpen);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<GlobalSearchHit[]>([]);
  const [found, setFound] = useState<FoundHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const nav = useMemo(() => NAV.filter((n) => !hidden.some((t) => t === tabFor(n.href)?.id)), [hidden]);

  // The shortcut toggles it (see GlobalShortcuts); another event lets touch UIs (the mobile
  // top-bar search button) can open the palette without a keyboard.
  useEffect(() => {
    const onToggle = () => setOpen((v) => !v);
    const onOpen = () => setOpen(true);
    window.addEventListener("toggle-command-palette", onToggle);
    window.addEventListener("open-command-palette", onOpen);
    return () => {
      window.removeEventListener("toggle-command-palette", onToggle);
      window.removeEventListener("open-command-palette", onOpen);
    };
  }, []);

  // Emptied on closing: opening may still be settling when typing begins.
  useEffect(() => {
    if (open) return;
    setQuery("");
    setHits([]);
    setFound([]);
    setActive(0);
  }, [open]);

  // Opening signals imminent navigation, so warm every jump target (full
  // prefetch; deduped against the sidebar's by the router cache) — Enter then
  // renders from cache instead of a skeleton.
  useEffect(() => {
    if (open) for (const { href } of nav) router.prefetch(href);
  }, [open, router, nav]);

  // Debounced cross-surface search.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setHits([]);
      setFound([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    // An answer to what was typed before must not replace the one to this.
    let current = true;
    const handle = setTimeout(async () => {
      const res = await searchEverything(q).catch(() => ({ tabs: [], library: [] }));
      if (!current) return;
      setHits(res.library);
      setFound(res.tabs.filter((h) => !hidden.includes(h.tab)));
      setSearching(false);
    }, 200);
    return () => {
      current = false;
      clearTimeout(handle);
    };
  }, [query, hidden]);

  const actionMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ACTIONS;
    return ACTIONS.filter(
      (a) => a.label.toLowerCase().includes(q) || (a.keywords ?? "").includes(q),
    );
  }, [query]);

  const navMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return nav;
    return nav.filter(
      (n) => n.label.toLowerCase().includes(q) || (n.keywords ?? "").includes(q),
    );
  }, [query, nav]);

  const preferences = useAllPreferences();
  const { commands, places } = useMemo(() => searchSettings(query, preferences, hidden, owner), [query, preferences, hidden, owner]);
  // An exact name still comes first, whatever settings also match.
  const before = actionMatches.length + navMatches.length;

  // Flattened option list for keyboard nav, in the order it's drawn.
  const searchAllHref =
    query.trim().length >= 2 ? `/search?q=${encodeURIComponent(query.trim())}` : null;

  const options = useMemo(
    () => [
      ...actionMatches.map((a) => ({ kind: "action" as const, node: a })),
      ...navMatches.map((n) => ({ kind: "nav" as const, href: n.href, node: n })),
      ...commands.map((c) => ({ kind: "setting" as const, node: c })),
      ...places.map((p) => ({ kind: "place" as const, href: p.href, node: p })),
      ...found.map((f) => ({ kind: "found" as const, href: f.href, node: f })),
      ...hits.map((h) => ({ kind: "hit" as const, href: h.href, node: h })),
      ...(searchAllHref ? [{ kind: "search-all" as const, href: searchAllHref, node: null }] : []),
    ],
    [actionMatches, navMatches, commands, places, found, hits, searchAllHref],
  );

  useEffect(() => {
    setActive((a) => Math.min(a, Math.max(0, options.length - 1)));
  }, [options.length]);

  const go = useCallback(
    (href: string) => {
      setOpen(false);
      router.push(href);
    },
    [router],
  );

  const runOption = useCallback(
    (opt: (typeof options)[number]) => {
      if (opt.kind === "action") {
        setOpen(false);
        opt.node.run(router);
      } else if (opt.kind === "setting") {
        // Stays open, so the next one can be tried and this one undone.
        setPreferences(opt.node.section, opt.node.patch);
      } else {
        go(opt.href);
      }
    },
    [go, router],
  );

  function onKeyDown(e: React.KeyboardEvent) {
    if (isComposing(e)) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, options.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (isEnter(e)) {
      e.preventDefault();
      const sel = options[active];
      if (sel) runOption(sel);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Content
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            inputRef.current?.focus();
          }}
          aria-describedby={undefined}
          className="fixed left-[50%] top-[15%] z-50 w-[calc(100%-2rem)] max-w-xl translate-x-[-50%] overflow-hidden rounded-xl border border-border bg-background shadow-lg duration-200 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          <DialogPrimitive.Title className="sr-only">Search and go to</DialogPrimitive.Title>
          <div data-tour="search-box" className="flex items-center gap-2 border-b border-border px-3">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onKeyDown}
              aria-label="Search and go to"
              placeholder="Go to a screen, change a setting or search"
              className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
            {searching && <Spinner className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
          </div>

          <div data-tour={query.trim() && options.length > 0 ? "search-found" : undefined} className="max-h-[60vh] overflow-y-auto p-1.5">
            {options.length === 0 ? (
              <div className="px-3 py-6 text-center text-sm text-muted-foreground">
                {query.trim().length >= 2 ? "No matches." : "Type to search."}
              </div>
            ) : (
              <>
                {actionMatches.length > 0 && (
                  <Section label="Actions">
                    {actionMatches.map((a, i) => (
                      <Row
                        key={a.label}
                        icon={a.icon}
                        title={a.label}
                        activeRow={active === i}
                        onHover={() => setActive(i)}
                        onClick={() => {
                          setOpen(false);
                          a.run(router);
                        }}
                      />
                    ))}
                  </Section>
                )}
                {navMatches.length > 0 && (
                  <Section label="Go to">
                    {navMatches.map((n, i) => {
                      const idx = actionMatches.length + i;
                      return (
                        <Row
                          key={n.href}
                          icon={n.icon}
                          title={n.label}
                          activeRow={active === idx}
                          onHover={() => setActive(idx)}
                          onClick={() => go(n.href)}
                        />
                      );
                    })}
                  </Section>
                )}
                {commands.length + places.length > 0 && (
                  <Section label="Settings">
                    {commands.map((c, i) => (
                      <Row
                        key={c.id}
                        icon={c.isOn ? <Check className="h-4 w-4 text-brand" /> : <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />}
                        title={c.label}
                        note={c.isOn ? "On now" : undefined}
                        activeRow={active === before + i}
                        onHover={() => setActive(before + i)}
                        onClick={() => {
                          setPreferences(c.section, c.patch);
                          inputRef.current?.focus();
                        }}
                      />
                    ))}
                    {places.map((p, i) => {
                      const idx = before + commands.length + i;
                      return (
                        <Row
                          key={p.id}
                          icon={<Settings className="h-4 w-4 text-muted-foreground" />}
                          title={p.label}
                          note={p.section}
                          activeRow={active === idx}
                          onHover={() => setActive(idx)}
                          onClick={() => go(p.href)}
                        />
                      );
                    })}
                  </Section>
                )}
                {found.length > 0 && (
                  <Section label="Yours">
                    {found.map((f, i) => {
                      const idx = before + commands.length + places.length + i;
                      return (
                        <Row
                          key={f.id}
                          icon={<TabIcon tab={f.tab} />}
                          title={f.title}
                          subtitle={f.note ?? undefined}
                          activeRow={active === idx}
                          onHover={() => setActive(idx)}
                          onClick={() => go(f.href)}
                        />
                      );
                    })}
                  </Section>
                )}
                {hits.length > 0 && (
                  <Section label="Library">
                    {hits.map((h, i) => {
                      const idx = before + commands.length + places.length + found.length + i;
                      return (
                        <Row
                          key={h.kind + h.id}
                          icon={hitIcon(h.kind)}
                          title={h.title}
                          subtitle={h.snippet ?? undefined}
                          activeRow={active === idx}
                          onHover={() => setActive(idx)}
                          onClick={() => go(h.href)}
                        />
                      );
                    })}
                  </Section>
                )}
                {searchAllHref && (
                  <Row
                    icon={<Search className="h-4 w-4 text-muted-foreground" />}
                    title={`Search the library for “${query.trim()}”`}
                    activeRow={active === options.length - 1}
                    onHover={() => setActive(options.length - 1)}
                    onClick={() => go(searchAllHref)}
                  />
                )}
              </>
            )}
          </div>
          <div className="flex items-center gap-3 border-t border-border px-3 py-2 text-2xs text-muted-foreground">
            <span>↑↓ navigate</span>
            <span>⏎ open</span>
            <span>esc close</span>
          </div>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mb-1">
      <div className="editorial-eyebrow-brand px-2 py-1">{label}</div>
      {children}
    </div>
  );
}

function Row({
  icon,
  title,
  subtitle,
  note,
  activeRow,
  onHover,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  note?: string;
  activeRow: boolean;
  onHover: () => void;
  onClick: () => void;
}) {
  return (
    <button
      // Keep the keyboard-highlighted row visible inside the scroll container.
      ref={activeRow ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}
      onMouseEnter={onHover}
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left text-sm",
        activeRow ? "bg-accent text-accent-foreground" : "text-foreground",
      )}
    >
      <span className="shrink-0">{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate">{title}</span>
        {subtitle && <span className="truncate text-xs text-muted-foreground">{subtitle}</span>}
      </span>
      {note && <span className="shrink-0 text-xs text-muted-foreground">{note}</span>}
    </button>
  );
}
