"use client";

import { useRouter } from "next/navigation";
import { Selector } from "@astryxdesign/core/Selector";
import type { ActivityLog } from "@/lib/vitals/types";

/** The choice lives in the address, so Back works. */
export function ActivityTypePicker({ types, value, path }: { types: ActivityLog["types"]; value: string; path: string }) {
  const router = useRouter();
  const all = types.reduce((sum, t) => sum + t.count, 0);
  return (
    <Selector
      label="Type of activity"
      isLabelHidden
      options={[
        { value: "", label: `All (${all})` },
        ...types.map((t) => ({ value: t.type, label: `${t.label} (${t.count})` })),
      ]}
      value={value}
      onChange={(type) => router.replace(type ? `${path}?${new URLSearchParams({ type })}` : path)}
    />
  );
}
