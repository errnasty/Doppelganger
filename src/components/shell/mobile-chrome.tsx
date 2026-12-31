"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronLeft, Search } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { AccountScreen } from "@/components/shell/account-menu";
import { useAddress } from "@/components/shell/address";
import { BrandMark } from "@/components/shell/brand-mark";
import { BrandName } from "@/components/shell/brand-name";
import {
  parentOf,
  sectionFor,
  tabFor,
  type Action,
  type Screen,
  type Tab,
  type TabId,
} from "@/components/shell/nav";
import { tabShortcuts } from "@/components/shell/home-shortcuts";
import { arrange, menuTabs } from "@/components/shell/menu";
import { LinkPendingReporter } from "@/components/shell/route-progress";
import { SectionControl } from "@/components/shell/section-control";
import { Spinner } from "@/components/ui/spinner";
import { usePreferences } from "@/lib/preferences/react";
import { buzz, isStill } from "@/lib/ui/motion";
import { cn } from "@/lib/utils";
import "./tab-bar.css";

const TabShortcuts = dynamic(() => import("@/components/shell/tab-shortcuts"), { ssr: false });

const TITLES: Record<string, string> = { "/search": "Search", "/welcome": "Welcome" };

/** Phone top bar: Back or the tab's sections (or its name, or on Home the app's), search and the account menu. */
export function TopBar({ accountName }: { accountName: string }) {
  const pathname = usePathname();
  const layout = usePreferences("layout");
  const found = tabFor(pathname);
  const tab = found && arrange(found, layout, pathname);
  const section = tab && sectionFor(tab, pathname);
  const parent = parentOf(pathname);

  return (
    <header
      className="flex shrink-0 items-center gap-[min(0.25rem,1vw)] border-b border-border bg-background pl-[min(0.75rem,3vw)] pr-[min(0.375rem,1.5vw)] lg:hidden"
      style={{
        height: "calc(3rem + env(safe-area-inset-top))",
        paddingTop: "env(safe-area-inset-top)",
      }}
    >
      <div className="min-w-0 flex-1">
        {parent ? (
          <Link href={parent.href} className="-ml-2 inline-flex h-11 motion-safe:animate-appear max-w-full items-center gap-0.5 pr-3 text-base font-semibold">
            <ChevronLeft aria-hidden className="h-5 w-5 shrink-0" />
            <span className="sr-only">Back to </span>
            <span className="truncate">{parent.label}</span>
          </Link>
        ) : tab && section && tab.sections!.length > 1 ? (
          <SectionControl tab={tab} active={section.id} />
        ) : tab?.id === "home" ? (
          // The tab bar says where this is. The sidebar has the logo on wide screens.
          <span className="flex items-center gap-2">
            <BrandMark className="h-5 w-auto" />
            <BrandName />
          </span>
        ) : (
          <span className="text-base font-semibold">
            {TITLES[pathname] ?? tab?.label ?? "Doppelgänger"}
          </span>
        )}
      </div>
      <IconButton
        label="Search"
        variant="ghost"
        data-tour="search"
        icon={<Search className="h-[18px] w-[18px]" />}
        onClick={() => window.dispatchEvent(new CustomEvent("open-command-palette"))}
      />
      <AccountScreen name={accountName} />
    </header>
  );
}

function isReading(params: { has(name: string): boolean }) {
  return params.has("article") || params.has("item") || params.has("doc");
}

/** Phone bottom bar: the tabs, with the active tab's action button above it. */
export function TabBar({ hidden }: { hidden: TabId[] }) {
  const { pathname } = useAddress();
  const active = tabFor(pathname);
  const layout = usePreferences("layout");
  const tabs = menuTabs(layout, hidden);
  const { held, hold, letGo } = useHold();
  return (
    <nav
      aria-label="Tabs"
      className="relative flex shrink-0 items-stretch border-t border-border bg-background lg:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ActionButton action={active?.action} />
      {tabs.map((tab) => (
        <Link
          key={tab.id}
          data-tab={tab.id}
          href={tab.href}
          // Always on screen, so every tab is warm before the first tap.
          prefetch={true}
          // The open tab again: back to its top.
          {...hold(tab, () => pathname === tab.href && document.querySelector("[data-scroller]")?.scrollTo(0, 0))}
          draggable={false}
          aria-current={tab.id === active?.id ? "page" : undefined}
          className={cn(
            "tab-hold group flex min-h-[3.25rem] flex-1 flex-col items-center pb-1 transition-colors duration-300",
            layout.tabLabels ? "pt-1.5" : "pt-[0.8125rem]",
            tab.id === active?.id ? "text-brand" : "text-muted-foreground",
          )}
        >
          <TabIcon icon={tab.icon} />
          <span className={cn(layout.tabLabels ? "text-2xs" : "sr-only", tab.id === active?.id && "font-semibold")}>
            {tab.label}
          </span>
          <LinkPendingReporter />
        </Link>
      ))}
      <Selector tabs={tabs} open={tabs.findIndex((tab) => tab.id === active?.id)} className={layout.tabLabels ? "top-1.5" : "top-[0.8125rem]"} />
      {held && <TabShortcuts tab={held.tab} link={held.link} shortcuts={tabShortcuts(held.tab.id)} onClose={letGo} />}
    </nav>
  );
}

/** As long as phones take for their own menus. */
const HOLD_MS = 450;
/** A finger that moves this far is on its way somewhere else. */
const STRAY_PX = 10;

/** Holding a tab, or asking for its menu with a mouse or the keyboard, opens its shortcuts. A tap still goes to it. */
function useHold() {
  const [held, setHeld] = useState<{ tab: Tab; link: HTMLElement } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const at = useRef({ x: 0, y: 0 });
  // The tap that ends a hold isn't one on the tab.
  const caught = useRef(false);
  useEffect(() => () => clearTimeout(timer.current), []);

  function hold(tab: Tab, tap: () => void) {
    const has = tabShortcuts(tab.id).length > 0;
    const open = (link: HTMLElement) => {
      clearTimeout(timer.current);
      if (caught.current) return;
      caught.current = true;
      buzz();
      setHeld({ tab, link });
    };
    const stop = () => clearTimeout(timer.current);
    return {
      onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
        caught.current = false;
        if (!has || e.pointerType === "mouse" || !e.isPrimary) return;
        at.current = { x: e.clientX, y: e.clientY };
        const link = e.currentTarget;
        clearTimeout(timer.current);
        timer.current = setTimeout(() => open(link), HOLD_MS);
      },
      onPointerMove: (e: React.PointerEvent) => {
        if (Math.hypot(e.clientX - at.current.x, e.clientY - at.current.y) > STRAY_PX) stop();
      },
      onPointerUp: stop,
      onPointerCancel: stop,
      onContextMenu: (e: React.MouseEvent<HTMLElement>) => {
        if (!has) return;
        e.preventDefault();
        open(e.currentTarget);
      },
      onClick: (e: React.MouseEvent) => {
        if (caught.current) e.preventDefault();
        else tap();
        caught.current = false;
      },
    };
  }
  return {
    held,
    hold,
    letGo: () => {
      setHeld(null);
      caught.current = false;
    },
  };
}

function TabIcon({ icon: Icon }: { icon: Screen["icon"] }) {
  const { pending } = useLinkStatus();
  return (
    <span className="grid h-[1.625rem] place-items-center">
      {pending ? (
        <Spinner className="h-5 w-5" />
      ) : (
        <Icon className="tab-icon h-5 w-5 transition-transform duration-150 ease-settle motion-safe:group-active:scale-90" />
      )}
    </span>
  );
}

// In step with the pages sliding across (page-slide.ts).
const GLIDE = "motion-safe:duration-[320ms] motion-safe:ease-[cubic-bezier(0.4,0,0.1,1)]";

/**
 * The pill on the open tab, which glides to the next one and takes its colour
 * on the way. It's a window onto a second row of icons, in white: the window
 * goes one way as the row goes the other, so the icons stay where they are and
 * turn white just where the pill is. Both only move, which stays smooth while
 * the new page is being drawn.
 */
function Selector({ tabs, open, className }: { tabs: Tab[]; open: number; className: string }) {
  // Only where it has moved to, not where it was when the app opened.
  const [start] = useState(open);
  const [moved, setMoved] = useState(false);
  if (open !== start && !moved) setMoved(true);
  if (open < 0) return null;
  return (
    <div
      aria-hidden
      data-tab={tabs[open].id}
      data-selector
      className={cn("pointer-events-none absolute left-0 h-[1.625rem] bg-brand text-brand-foreground motion-safe:transition-[translate,background-color]", GLIDE, className)}
      style={{ width: `${100 / tabs.length}%`, translate: `${open * 100}%`, clipPath: "inset(0 calc(50% - 1.5rem) round 1rem)" }}
    >
      <div
        className={cn("flex h-full motion-safe:transition-[translate]", GLIDE)}
        style={{ width: `${tabs.length * 100}%`, translate: `${(-open * 100) / tabs.length}%` }}
      >
        {tabs.map(({ id, icon: Icon }, i) => (
          <span key={id} data-icon={id} className="grid flex-1 place-items-center">
            <Icon className={cn("h-5 w-5", moved && i === open && "tab-nod")} />
          </span>
        ))}
      </div>
    </div>
  );
}

/** The tab's one main action. Hidden while reading and on screens with a task of their own, such as the plan, which is asked for changes there. */
function ActionButton({ action }: { action: Action | undefined }) {
  const router = useRouter();
  const { pathname, params } = useAddress();
  const button = useMakesWay(pathname);
  if (!action || ("href" in action && pathname === action.href) || parentOf(pathname) || pathname.startsWith("/body/plan") || isReading(params)) return null;
  const Icon = action.icon;
  return (
    <div
      key={action.label}
      ref={button}
      // The keyboard can still reach it when it has faded, and brings it back.
      className="absolute bottom-full right-4 mb-4 rounded-full shadow-lg motion-safe:animate-pop focus-within:!pointer-events-auto focus-within:![translate:none] focus-within:!opacity-100"
    >
      <Button
        label={action.label}
        isIconOnly
        size="lg"
        variant="primary"
        icon={<Icon className="h-5 w-5" />}
        onClick={() => ("href" in action ? router.push(action.href) : window.dispatchEvent(new CustomEvent(action.event)))}
      />
    </div>
  );
}

/** How far a finger scrolls, in pixels, to fade the button out or back in. */
const FADE_PX = 160;

/** Fades what it's put on with the scrolling itself: out on the way down, back in on the way up, and still when that stops. */
function useMakesWay(pathname: string) {
  const button = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let [box, last, gone]: [Element | null, number, number] = [null, 0, 0];
    const show = () => {
      if (!button.current) return;
      const { style } = button.current;
      const share = gone / FADE_PX;
      style.opacity = share ? String(1 - share) : "";
      style.translate = share && !isStill() ? `0 ${share}rem` : "";
      style.pointerEvents = share > 0.7 ? "none" : "";
    };
    show();
    // Each screen has its own scrolling box. Theirs don't bubble, so they're caught on the way in.
    const onScroll = (e: Event) => {
      const el = e.target;
      if (!(el instanceof Element) || el.scrollHeight <= el.clientHeight || el.clientHeight < innerHeight / 2) return;
      const top = Math.min(Math.max(0, el.scrollTop), el.scrollHeight - el.clientHeight);
      if (el !== box) [box, last] = [el, top];
      // Never further gone than the page is scrolled, so it's whole at the top.
      gone = Math.min(top, FADE_PX, Math.max(0, gone + top - last));
      last = top;
      show();
    };
    document.addEventListener("scroll", onScroll, { passive: true, capture: true });
    return () => document.removeEventListener("scroll", onScroll, { capture: true });
  }, [pathname]);
  return button;
}
