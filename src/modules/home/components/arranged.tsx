"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { takeHomeStale } from "@/lib/home-stale";
import { onHome } from "@/lib/preferences/home";
import { usePreferences, usePreferencesSync } from "@/lib/preferences/react";
import type { HomeSectionId } from "@/lib/preferences/schema";
import { cn } from "@/lib/utils";

/** Which side of a wide screen a section belongs on. A phone has one column. */
const LEFT: readonly HomeSectionId[] = ["double", "skills", "budgets", "reading", "tasks", "activities"];

/**
 * Home's sections in the order each person chose, without the ones they hid.
 * What a section holds comes ready from the server; only its place is decided
 * here, so a change in Settings shows the moment they come back. Something just
 * added is still `undefined`: its place is kept while the server is asked again.
 *
 * The page keeps that order for screen readers and the Tab key too. On a wide
 * screen, neighbours on the right share one box, so that the usual order gives
 * two plain columns.
 */
export function Arranged({ sections, before }: { sections: Record<HomeSectionId, React.ReactNode | undefined>; before: React.ReactNode }) {
  const shown = onHome(usePreferences("home"));
  const sync = usePreferencesSync();
  const router = useRouter();
  const missing = shown.filter((id) => sections[id] === undefined).join();
  // The server goes by what the account has, so it's asked once that is saved.
  useEffect(() => {
    if (sync === "saved" && (takeHomeStale() || missing)) router.refresh();
  }, [missing, sync, router]);
  const part = (id: HomeSectionId) =>
    sections[id] === undefined && sync !== "offline" ? <Skeleton className="h-28 rounded-lg" /> : sections[id];

  const boxes: { left: boolean; ids: HomeSectionId[] }[] = [];
  for (const id of shown) {
    const left = LEFT.includes(id);
    const last = boxes.at(-1);
    if (!left && last && !last.left) last.ids.push(id);
    else boxes.push({ left, ids: [id] });
  }
  // What there is to set up opens the right-hand column.
  const first = boxes.findIndex((b) => !b.left);
  const lefts = boxes.filter((b) => b.left).length;
  const rights = boxes.length - lefts;
  const rows = Math.max(lefts, rights, 1);
  const twoColumns = lefts > 0 && rights > 0;

  let leftRow = 0;
  let rightRow = 0;
  let step = 0;
  return (
    <>
      {first < 0 && before}
      <div
        className={cn("grid gap-x-14 gap-y-8", twoColumns ? "lg:grid-cols-2" : "lg:mx-auto lg:w-full lg:max-w-xl")}
        style={{ gridTemplateRows: twoColumns ? `repeat(${rows - 1}, auto) 1fr` : undefined }}
      >
        {boxes.map((box, i) => {
          const at = box.left ? ++leftRow : ++rightRow;
          const last = at === (box.left ? lefts : rights);
          return (
            <div
              key={box.ids[0]}
              className={cn(
                "home-box flex min-w-0 flex-col gap-8 empty:hidden",
                // On a phone, a line under the double sets it apart from the rest.
                shown[0] === "double" && i === 1 && "max-lg:border-t max-lg:border-border max-lg:pt-8",
              )}
              style={
                twoColumns
                  ? ({ "--column": box.left ? 1 : 2, "--row": `${at} / ${last ? rows + 1 : at + 1}` } as React.CSSProperties)
                  : undefined
              }
            >
              {i === first && before}
              {box.ids.map((id) =>
                // The double draws itself in; the others follow one another.
                id === "double" ? (
                  <div key={id}>{part(id)}</div>
                ) : (
                  <div key={id} className="opening-rise empty:hidden" style={{ animationDelay: `${300 + Math.min(step++, 6) * 80}ms` }}>
                    {part(id)}
                  </div>
                ),
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
