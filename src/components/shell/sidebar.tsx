"use client";

import { useEffect, useRef, type ComponentProps } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Kbd } from "@astryxdesign/core/Kbd";
import { useResizable } from "@astryxdesign/core/Resizable";
import { SideNav, SideNavItem } from "@astryxdesign/core/SideNav";
import { AccountMenu } from "@/components/shell/account-menu";
import { useAddress } from "@/components/shell/address";
import { BrandMark } from "@/components/shell/brand-mark";
import { BrandName } from "@/components/shell/brand-name";
import { menuTabs } from "@/components/shell/menu";
import { activeScreen, sectionFor, tabFor, type TabId } from "@/components/shell/nav";
import { LinkPendingReporter } from "@/components/shell/route-progress";
import { useKeysFor } from "@/lib/shortcuts/react";
import { usePreferences } from "@/lib/preferences/react";
import { RANGES } from "@/lib/preferences/schema";
import { setPreferences } from "@/lib/preferences/store";

/** Always on screen, so each destination is fetched once and opens instantly. */
function WarmLink({ children, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link {...props} prefetch={true}>
      {children}
      <LinkPendingReporter />
    </Link>
  );
}

/** Its width and whether it's folded away, as set here, in Settings or by a shortcut. */
function useSidebarSize() {
  const { sidebarWidth, sidebarCollapsed } = usePreferences("layout");
  const settled = useRef<ReturnType<typeof setTimeout>>(undefined);
  const known = useRef(sidebarWidth);
  const region = useResizable({
    defaultSize: sidebarWidth,
    minSize: RANGES.sidebarWidth.min,
    maxSize: RANGES.sidebarWidth.max,
    collapsible: true,
    collapsedSize: 160,
    isCollapsed: sidebarCollapsed,
    onCollapseChange: (collapsed) => setPreferences("layout", { sidebarCollapsed: collapsed }),
    onSizeChange: (width) => {
      // Once the drag pauses, not on every pixel of it.
      clearTimeout(settled.current);
      settled.current = setTimeout(() => {
        if (width < RANGES.sidebarWidth.min) return;
        known.current = Math.round(width);
        setPreferences("layout", { sidebarWidth: known.current });
      }, 250);
    },
  });
  const { resize } = region;
  useEffect(() => {
    if (sidebarWidth === known.current) return;
    known.current = sidebarWidth;
    resize(sidebarWidth);
  }, [sidebarWidth, resize]);
  return region;
}

/** Navigation on wide screens: the tabs, with the open tab's screens under it. */
export function Sidebar({ accountName, hidden }: { accountName: string; hidden: TabId[] }) {
  const { pathname, params } = useAddress();
  const layout = usePreferences("layout");
  const region = useSidebarSize();
  const folded = layout.sidebarCollapsed;
  const activeTab = tabFor(pathname);
  const searchKeys = useKeysFor("search");
  const openSearch = () => window.dispatchEvent(new CustomEvent("open-command-palette"));

  return (
    <div className="hidden h-full shrink-0 border-r border-border lg:block">
      <SideNav
        aria-label="Main"
        resizable={region}
        header={
          folded ? (
            <div className="flex flex-col items-center gap-2 py-2">
              <BrandMark className="h-[19px] w-auto" />
              <span data-tour="account"><AccountMenu name={accountName} /></span>
            </div>
          ) : (
            <div className="flex items-center gap-2 px-2 py-2">
              <BrandMark className="h-[19px] w-auto" />
              <BrandName className="h-[19px] flex-1" />
              <span data-tour="account"><AccountMenu name={accountName} /></span>
            </div>
          )
        }
        topContent={
          folded ? (
            <Button label="Search" data-tour="search" isIconOnly variant="secondary" size="sm" icon={<Search className="h-3.5 w-3.5" />} onClick={openSearch} />
          ) : (
            <Button
              label="Search"
              data-tour="search"
              variant="secondary"
              size="sm"
              width="100%"
              icon={<Search className="h-3.5 w-3.5" />}
              endContent={searchKeys && <Kbd keys={searchKeys} />}
              onClick={openSearch}
            />
          )
        }
      >
        {menuTabs(layout, hidden, pathname).map((tab) => {
          const Icon = tab.icon;
          const isActive = tab.id === activeTab?.id;
          const section = isActive ? sectionFor(tab, pathname) : undefined;
          return (
            <div key={tab.id} data-tab={tab.id}>
              <SideNavItem
                label={tab.label}
                as={WarmLink}
                href={tab.href}
                icon={<Icon className="tab-icon h-4 w-4" />}
                isSelected={isActive && (folded || !section)}
              />
              {isActive &&
                tab.sections?.map((s) => (
                  <div key={s.id} className={folded ? undefined : "pl-5"}>
                    {(s.screens ?? [s]).map((screen) => {
                      const ScreenIcon = screen.icon;
                      const selected = s === section && (!s.screens || screen === activeScreen(s, pathname, params.get("sort")));
                      return (
                        <SideNavItem
                          key={screen.href}
                          label={screen.label}
                          as={WarmLink}
                          href={screen.href}
                          icon={<ScreenIcon className={folded ? "h-3.5 w-3.5" : "h-4 w-4"} />}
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
