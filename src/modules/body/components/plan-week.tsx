"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dayLabel } from "@/lib/days";
import { cn } from "@/lib/utils";
import type { PlanDay } from "@/modules/body/lib/plan/rules";
import { titleOf } from "@/modules/body/lib/plan/words";
import { PlanIcon } from "./plan-icon";

/** Seven days, each with what it holds, and the way to the other week. */
export function PlanWeek({ days, open, today, onOpen }: { days: PlanDay[]; open: string; today: string; onOpen: (day: string) => void }) {
  const next = days.findIndex((d) => d.day === open) >= 7;
  const week = days.slice(next ? 7 : 0, next ? 14 : 7);
  // To the first day that holds something there, or its first.
  const turn = () => {
    const other = days.slice(next ? 0 : 7, next ? 7 : 14);
    onOpen((other.find((d) => d.day >= today && d.items.length) ?? other.find((d) => d.day >= today) ?? other[0]).day);
  };
  return (
    <section aria-label={next ? "Next week" : "This week"} className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <h2 className="editorial-display text-xl">{next ? "Next week" : "This week"}</h2>
        <Button variant="ghost" size="sm" onClick={turn} className="-mr-2 text-muted-foreground">
          {next && <ChevronLeft aria-hidden />}
          {next ? "This week" : "Next week"}
          {!next && <ChevronRight aria-hidden />}
        </Button>
      </div>
      <div className="grid grid-cols-7 gap-1">
        {week.map(({ day, items }) => {
          const chosen = day === open;
          return (
            <button
              key={day}
              type="button"
              aria-pressed={chosen}
              aria-current={day === today ? "date" : undefined}
              aria-label={`${dayLabel(day)}: ${items.map((i) => `${titleOf(i)}${i.status ? `, ${i.status}` : ""}`).join(" and ") || "nothing planned"}`}
              onClick={() => onOpen(day)}
              className={cn(
                "flex min-h-16 min-w-0 flex-col items-center justify-center gap-1.5 rounded-lg border text-sm transition-colors",
                chosen ? "border-brand bg-brand/10 text-foreground" : "border-transparent text-muted-foreground hover:bg-accent",
              )}
            >
              <span className={cn(day === today && "font-semibold text-foreground")}>{dayLabel(day).slice(0, 3)}</span>
              <span className="flex h-5 items-center gap-0.5 text-foreground">
                {items.slice(0, 2).map((item, i) => (
                  <PlanIcon key={i} item={item} className={items.length > 1 ? "h-4 w-4" : undefined} />
                ))}
                {!items.length && <span aria-hidden className="h-1 w-1 rounded-full bg-foreground/25" />}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
