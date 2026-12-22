"use client";

import { useOptimistic, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";

/** Picks how far back the charts on a screen go, kept in the address as ?days=. */
export function RangeControl({
  path,
  value,
  options,
}: {
  path: string;
  value: string;
  options: { value: string; label: string }[];
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [shown, setShown] = useOptimistic(value);
  return (
    <SegmentedControl
      label="Time range"
      size="sm"
      value={shown}
      onChange={(next) =>
        startTransition(() => {
          setShown(next);
          router.replace(`${path}?days=${next}`);
        })
      }
    >
      {options.map((o) => (
        <SegmentedControlItem key={o.value} value={o.value} label={o.label} />
      ))}
    </SegmentedControl>
  );
}
