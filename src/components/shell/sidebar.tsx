"use client";

import { useEffect, useState, type ComponentProps } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Kbd } from "@astryxdesign/core/Kbd";
import { SideNav, SideNavItem } from "@astryxdesign/core/SideNav";
import { AccountMenu } from "@/components/shell/account-menu";
import { BrandMark } from "@/components/shell/brand-mark";
import { activeScreen, sectionFor, tabFor, visibleTabs } from "@/components/shell/nav";
import { LinkPendingReporter } from "@/components/shell/route-progress";

/** Always on screen, so each destination is fetched once and opens instantly. */
function WarmLink({ children, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link {...props} prefetch={true}>
      {children}
      <LinkPendingReporter />
    </Link>
  );
}

/** Navigation on wide screens: the tabs, with the open tab's screens under it. */
export function Sidebar({
  accountName,
  showUnfinished,
}: {
  accountName: string;
  showUnfinished: boolean;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const activeTab = tabFor(pathname);
  // ⌘ on macOS, Ctrl elsewhere. Resolved after mount to avoid a hydration mismatch.
  const [mod, setMod] = useState("⌘");
  useEffect(() => {
    setMod(/mac|iphone|ipad|ipod/i.test(navigator.userAgent) ? "⌘" : "Ctrl ");
  }, []);

  return (
    <div className="hidden h-full w-60 shrink-0 border-r border-border lg:block">
      <SideNav
        aria-label="Main"
        style={{ width: "100%" }}
        header={
          <div className="flex items-center gap-2 px-2 py-2">
            <BrandMark className="h-[15px] w-[18px]" />
            <span className="flex-1 text-base font-semibold tracking-tight">Doppelgänger</span>
            <AccountMenu name={accountName} />
          </div>
        }
        topContent={
          <Button
            label="Search"
            variant="secondary"
            size="sm"
            width="100%"
            icon={<Search className="h-3.5 w-3.5" />}
            endContent={<Kbd keys={`${mod}K`} />}
            onClick={() => window.dispatchEvent(new CustomEvent("open-command-palette"))}
          />
        }
      >
        {visibleTabs(showUnfinished).map((tab) => {
          const Icon = tab.icon;
          const isActive = tab.id === activeTab?.id;
          const section = isActive ? sectionFor(tab, pathname) : undefined;
          return (
            <div key={tab.id}>
              <SideNavItem
                label={tab.label}
                as={WarmLink}
                href={tab.href}
                icon={<Icon className="h-4 w-4" />}
                isSelected={isActive && !section}
              />
              {isActive &&
                tab.sections?.map((s) => (
                  <div key={s.id} className="pl-5">
                    {(s.screens ?? [s]).map((screen) => {
                      const ScreenIcon = screen.icon;
                      const selected =
                        s === section &&
                        (!s.screens || screen === activeScreen(s, pathname, params.get("sort")));
                      return (
                        <SideNavItem
                          key={screen.href}
                          label={screen.label}
                          as={WarmLink}
                          href={screen.href}
                          icon={<ScreenIcon className="h-4 w-4" />}
                          isSelected={selected}
                        />
                      );
                    })}
                  </div>
                ))}
            </div>
          );
        })}
      </SideNav>
    </div>
  );
}
