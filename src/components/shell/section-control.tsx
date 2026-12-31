"use client";

import { useEffect, useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, FolderTree } from "lucide-react";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { useAddress } from "@/components/shell/address";
import { activeScreen, type Section, type Tab } from "@/components/shell/nav";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FolderDrawer } from "@/modules/mind/components/shell/folder-drawer";

/**
 * A tab's sub-screens as one segmented control. The open section goes by the
 * name of the screen it's on when it has several, and a tap on it lists them.
 */
export function SectionControl({ tab, active }: { tab: Tab; active: string | undefined }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  // Moves the highlight at once; the screen follows when it has loaded.
  const [value, setValue] = useOptimistic(active ?? "");
  const [open, setOpen] = useState(false);
  const { pathname, params } = useAddress();
  const sections = tab.sections;

  useEffect(() => {
    for (const s of sections ?? []) router.prefetch(s.href);
  }, [router, sections]);

  if (!sections) return null;
  const listed = sections.find((s) => s.id === value && s.id === active && (s.hasFolders || (s.screens?.length ?? 0) > 1));
  const current = listed && activeScreen(listed, pathname, params.get("sort"));
  return (
    <div data-tour="sections" className="section-room relative">
      <SegmentedControl
        label={`${tab.label} sections`}
        size="sm"
        layout="fill"
        className="section-tabs"
        value={value}
        onChange={(id) => {
          const next = sections.find((s) => s.id === id);
          if (!next) return;
          startTransition(() => {
            setValue(id);
            router.push(next.href);
          });
        }}
      >
        {sections.map((s) =>
          s === listed ? (
            <SegmentedControlItem
              key={s.id}
              value={s.id}
              label={current?.label ?? s.label}
              icon={<ChevronDown className="size-[1em]" />}
              aria-haspopup="menu"
              aria-expanded={open}
              onClick={() => setOpen(true)}
            />
          ) : (
            <SegmentedControlItem key={s.id} value={s.id} label={s.short ?? s.label} />
          ),
        )}
      </SegmentedControl>
      {listed && <Screens section={listed} current={current?.href} open={open} setOpen={setOpen} />}
    </div>
  );
}

function Screens({
  section,
  current,
  open,
  setOpen,
}: {
  section: Section;
  current: string | undefined;
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  const router = useRouter();
  const [drawer, setDrawer] = useState(false);
  return (
    <>
      <DropdownMenu open={open} onOpenChange={setOpen}>
        {/* Only somewhere to hang the list: the section itself opens it. */}
        <DropdownMenuTrigger tabIndex={-1} aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-0" />
        <DropdownMenuContent align="center" className="w-56">
          {section.screens!.map((s) => (
            <DropdownMenuItem
              key={s.href}
              className="min-h-11 gap-3 data-[current]:font-semibold"
              data-current={s.href === current || undefined}
              aria-current={s.href === current ? "page" : undefined}
              onSelect={() => router.push(s.href)}
            >
              <s.icon className="h-4 w-4 text-muted-foreground" />
              {s.label}
            </DropdownMenuItem>
          ))}
          {section.hasFolders && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="min-h-11 gap-3" onSelect={() => setDrawer(true)}>
                <FolderTree className="h-4 w-4 text-muted-foreground" />
                Folders and tags
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {section.hasFolders && <FolderDrawer open={drawer} onClose={() => setDrawer(false)} />}
    </>
  );
}
