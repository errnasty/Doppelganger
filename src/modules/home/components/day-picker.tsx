"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DateInput, type DateInputProps } from "@astryxdesign/core/DateInput";
import { IconButton } from "@astryxdesign/core/IconButton";
import { addDays, fullDay } from "@/lib/days";

type IsoDate = NonNullable<DateInputProps["value"]>;

/** Moves Your day a day back or on, or straight to a date. */
export function DayPicker({ day, today }: { day: string; today: string }) {
  const router = useRouter();
  const [moving, startMoving] = useTransition();
  const go = (to: string) => startMoving(() => router.replace(`/home/day?day=${to}`, { scroll: false }));
  return (
    <div aria-busy={moving} className="flex items-end gap-2">
      <div className="min-w-0 flex-1">
        <DateInput label="Day" width="100%" format={fullDay} value={day as IsoDate} max={today as IsoDate} onChange={(to) => to && to !== day && go(to)} />
      </div>
      <IconButton label="Day before" variant="ghost" icon={<ChevronLeft className="h-4 w-4" />} onClick={() => go(addDays(day, -1))} />
      <IconButton label="Day after" variant="ghost" icon={<ChevronRight className="h-4 w-4" />} isDisabled={day >= today} onClick={() => go(addDays(day, 1))} />
    </div>
  );
}
