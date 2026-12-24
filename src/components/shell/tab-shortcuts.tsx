"use client";

import { useRouter } from "next/navigation";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { HomeShortcut } from "@/components/shell/home-shortcuts";
import type { Tab } from "@/components/shell/nav";

/** What a held tab offers, just above it. Lets go of `link` when it closes. */
export default function TabShortcuts({ tab, link, shortcuts, onClose }: { tab: Tab; link: HTMLElement; shortcuts: HomeShortcut[]; onClose: () => void }) {
  const router = useRouter();
  const { left, top, width, height } = link.getBoundingClientRect();
  return (
    <DropdownMenu open onOpenChange={(open) => !open && onClose()}>
      <DropdownMenuTrigger tabIndex={-1} aria-hidden className="pointer-events-none fixed" style={{ left, top, width, height }} />
      <DropdownMenuContent
        side="top"
        sideOffset={8}
        collisionPadding={12}
        aria-label={`${tab.label} shortcuts`}
        data-tab={tab.id}
        className="w-52 origin-[var(--radix-dropdown-menu-content-transform-origin)] motion-safe:data-[state=open]:zoom-in-95"
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          link.focus({ preventScroll: true });
        }}
      >
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">{tab.label}</DropdownMenuLabel>
        {shortcuts.map((s) => (
          <DropdownMenuItem
            key={s.id}
            className="min-h-11 gap-3"
            // After the menu has closed: what opens next takes the keyboard.
            onSelect={() => setTimeout(() => ("href" in s ? router.push(s.href) : window.dispatchEvent(new CustomEvent(s.event))))}
          >
            <s.icon aria-hidden className="h-4 w-4 text-brand" />
            {s.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
