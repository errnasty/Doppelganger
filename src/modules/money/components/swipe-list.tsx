"use client";

import { useEffect, useRef, useState } from "react";
import { useSave } from "@/components/use-save";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useArrivals } from "@/components/arrivals";
import { sayWithNote } from "./say-undo";
import { toast } from "@/lib/toast";
import { setCategory } from "@/modules/money/actions";
import type { categoryOptions } from "./category-options";
import { SplitDialog, type Splitting } from "./split-dialog";

/** Far enough aside to count as open. */
const OPEN_PX = 40;

/** Listens for every `SwipeRow` in it. */
export function SwipeList({
  options,
  split,
  children,
}: {
  options: ReturnType<typeof categoryOptions>;
  /** The category for what friends owe, unless it's gone. */
  split: string | null;
  children: React.ReactNode;
}) {
  const { pending, save } = useSave();
  useArrivals(children);
  const [splitting, setSplitting] = useState<Splitting | null>(null);
  const [picking, setPicking] = useState<{ row: HTMLElement; at: DOMRect } | null>(null);

  // Fifty rows that can all scroll take a slow phone a quarter of a second to
  // draw. So only those on the screen, or about to be, have anything to slide to.
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!matchMedia("(pointer: coarse)").matches) return;
    const seen = new IntersectionObserver(
      (rows) => rows.forEach((r) => r.target.toggleAttribute("data-near", r.isIntersecting)),
      { rootMargin: "150px" },
    );
    list.current!.querySelectorAll("[data-payment]").forEach((row) => seen.observe(row));
    return () => seen.disconnect();
  }, [children]);

  function file(row: HTMLElement, categoryId: string, label: string) {
    save(async () => {
      const result = await setCategory(row.dataset.payment!, categoryId);
      if (result.ok) sayWithNote(`Now in ${label}`, result.data.undo);
      else toast.error(result.error);
      row.scrollTo({ left: 0, behavior: "smooth" });
      return result;
    });
  }

  function tap(e: React.MouseEvent) {
    const button = (e.target as Element).closest<HTMLElement>("[data-file]");
    const row = button?.closest<HTMLElement>("[data-payment]");
    if (!button || !row || pending) return;
    if (button.dataset.file === "pick") setPicking({ row, at: button.getBoundingClientRect() });
    else {
      const { payment, category, split: known } = row.dataset;
      setSplitting({ id: payment!, unsorted: split !== null && category === split, ...JSON.parse(known!) });
      row.scrollTo({ left: 0, behavior: "smooth" });
    }
  }

  return (
    <div
      ref={list}
      className="contents"
      onClick={tap}
      // Out of the keyboard's and the screen reader's way until it's slid open.
      onScrollCapture={(e) => {
        const row = e.target as HTMLElement;
        row.querySelector?.(":scope > .swipe-actions")?.toggleAttribute("inert", row.scrollLeft < OPEN_PX);
      }}
    >
      {children}
      {splitting && <SplitDialog payment={splitting} onClose={() => setSplitting(null)} />}
      {picking && (
        <DropdownMenu open onOpenChange={(open) => !open && setPicking(null)}>
          <DropdownMenuTrigger
            tabIndex={-1}
            aria-hidden
            className="pointer-events-none fixed"
            style={{ left: picking.at.left, top: picking.at.top, width: picking.at.width, height: picking.at.height }}
          />
          <DropdownMenuContent align="end" className="max-h-[50vh] w-60 overflow-y-auto">
            {options.map((group) => (
              <div key={group.title} role="group" aria-label={group.title}>
                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">{group.title}</DropdownMenuLabel>
                {group.options.map((o) => (
                  <DropdownMenuItem
                    key={o.value}
                    className="min-h-11 data-[current]:font-semibold"
                    data-current={o.value === picking.row.dataset.category || undefined}
                    onSelect={() => file(picking.row, o.value, o.label)}
                  >
                    {o.label}
                  </DropdownMenuItem>
                ))}
              </div>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
