"use client";

import { useEffect, useOptimistic, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import type { Tab } from "@/components/shell/nav";

/** A tab's sub-screens as one segmented control. */
export function SectionControl({ tab, active }: { tab: Tab; active: string | undefined }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  // Moves the highlight at once; the screen follows when it has loaded.
  const [value, setValue] = useOptimistic(active ?? "");
  const sections = tab.sections;

  useEffect(() => {
    for (const s of sections ?? []) router.prefetch(s.href);
  }, [router, sections]);

  if (!sections) return null;
  return (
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
      {sections.map((s) => (
        <SegmentedControlItem key={s.id} value={s.id} label={s.short ?? s.label} />
      ))}
    </SegmentedControl>
  );
}
