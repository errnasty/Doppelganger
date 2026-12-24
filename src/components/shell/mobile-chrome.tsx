"use client";

import { useEffect, useRef } from "react";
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
  type TabId,
} from "@/components/shell/nav";
import { arrange, menuTabs } from "@/components/shell/menu";
import { LinkPendingReporter } from "@/components/shell/route-progress";
import { SectionControl } from "@/components/shell/section-control";
import { Spinner } from "@/components/ui/spinner";
import { usePreferences } from "@/lib/preferences/react";
import { isStill } from "@/lib/ui/motion";
import { cn } from "@/lib/utils";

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
      className="flex shrink-0 items-center gap-1 border-b border-border bg-background pl-3 pr-1.5 lg:hidden"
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
  return (
    <nav
      aria-label="Tabs"
      className="relative flex shrink-0 items-stretch border-t border-border bg-background lg:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ActionButton action={active?.action} />
      {menuTabs(layout, hidden).map((tab) => (
        <Link
          key={tab.id}
          data-tab={tab.id}
          href={tab.href}
          // Always on screen, so every tab is warm before the first tap.
          prefetch={true}
          // The open tab again: back to its top.
          onClick={() => pathname === tab.href && document.querySelector("[data-scroller]")?.scrollTo(0, 0)}
          aria-current={tab.id === active?.id ? "page" : undefined}
          className={cn(
            "group flex min-h-[3.25rem] flex-1 flex-col items-center justify-center py-1 transition-colors",
            tab.id === active?.id ? "text-brand" : "text-muted-foreground",
          )}
        >
          <TabIcon icon={tab.icon} open={tab.id === active?.id} />
          <span className={cn(layout.tabLabels ? "text-2xs" : "sr-only", tab.id === active?.id && "font-semibold")}>
            {tab.label}
          </span>
          <LinkPendingReporter />
        </Link>
      ))}
    </nav>
  );
}

/** The open tab's icon stands in a pill of its colour. */
function TabIcon({ icon: Icon, open }: { icon: Screen["icon"]; open: boolean }) {
  const { pending } = useLinkStatus();
  return (
    <span className={cn("grid h-[1.625rem] w-12 place-items-center rounded-full transition-colors", open && "bg-brand text-brand-foreground")}>
      {pending ? (
        <Spinner className="h-5 w-5" />
      ) : (
        <Icon
          className={cn("h-5 w-5 transition-transform duration-150 ease-settle motion-safe:group-active:scale-90", !open && "tab-icon")}
        />
      )}
    </span>
  );
}

/** The tab's one main action. Hidden while reading and on screens with a task of their own. */
function ActionButton({ action }: { action: Action | undefined }) {
  const router = useRouter();
  const { pathname, params } = useAddress();
  const button = useMakesWay(pathname);
  if (!action || ("href" in action && pathname === action.href) || parentOf(pathname) || isReading(params)) return null;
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
