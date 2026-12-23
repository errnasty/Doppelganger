"use client";

import Link from "next/link";
import { Type } from "lucide-react";
import { Popover } from "@astryxdesign/core/Popover";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Selector } from "@astryxdesign/core/Selector";
import { Slider } from "@astryxdesign/core/Slider";
import { Button } from "@/components/ui/button";
import { PAPER_CHOICES, READING_FONT_CHOICES } from "@/lib/preferences/options";
import { usePreferences } from "@/lib/preferences/react";
import { RANGES, type Preferences } from "@/lib/preferences/schema";
import { setPreferences } from "@/lib/preferences/store";

type Reading = Preferences["reading"];
const set = (patch: Partial<Reading>) => setPreferences("reading", patch);
const percent = (n: number) => `${n}%`;

/** How text reads, changed without leaving it. The same settings as in Settings. */
export function ReaderControls() {
  const reading = usePreferences("reading");
  return (
    <Popover
      label="Reader settings"
      placement="below"
      alignment="end"
      width={272}
      content={
        <div className="flex flex-col gap-4">
          <Selector
            label="Font"
            options={READING_FONT_CHOICES.map((f) => ({ value: f.id, label: f.label }))}
            value={reading.font}
            onChange={(font) => set({ font: font as Reading["font"] })}
          />
          <Slider label="Text size" valueDisplay="text" formatValue={percent} {...RANGES.readingSize} value={reading.size} onChange={(size: number) => set({ size })} />
          <Slider
            label="Line spacing"
            valueDisplay="text"
            formatValue={percent}
            {...RANGES.readingLeading}
            value={reading.leading}
            onChange={(leading: number) => set({ leading })}
          />
          <SegmentedControl label="Paper" layout="fill" size="sm" value={reading.paper} onChange={(paper) => set({ paper: paper as Reading["paper"] })}>
            {PAPER_CHOICES.map((p) => (
              <SegmentedControlItem key={p.id} value={p.id} label={p.label} />
            ))}
          </SegmentedControl>
          <Link href="/settings?section=reading" className="text-xs text-muted-foreground underline underline-offset-2">
            All reading settings
          </Link>
        </div>
      }
    >
      <Button size="icon" variant="ghost" title="Reader settings" aria-label="Reader settings">
        <Type className="h-4 w-4" />
      </Button>
    </Popover>
  );
}
