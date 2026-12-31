"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { tabFor } from "@/components/shell/nav";
import { dayIn, mondayOf } from "@/lib/days";
import { getScopedItem, setScopedItem } from "@/lib/settings";

const KEY = "visit.v1";
/** A tab passed through on the way to another wasn't used. */
const STAYED_MS = 2_000;

/** Says once a week and tab that it was opened. What it's for is in lib/visits/store.ts. */
export function NoteVisit() {
  const tab = tabFor(usePathname())?.id;
  useEffect(() => {
    if (!tab) return;
    const timer = setTimeout(() => {
      // Where they are, as the server counts it: by UTC, a Sunday evening in America would use up the next week.
      const week = mondayOf(dayIn(Intl.DateTimeFormat().resolvedOptions().timeZone));
      try {
        const [saved, ...tabs] = (getScopedItem(KEY) ?? "").split(",");
        const told = saved === week ? tabs : [];
        if (told.includes(tab)) return;
        fetch("/api/visit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tab }), keepalive: true })
          .then((res) => {
            if (res.ok) setScopedItem(KEY, [week, ...told, tab].join());
          })
          // Offline: the next visit says it.
          .catch(() => {});
      } catch {
        // No storage: not counted.
      }
    }, STAYED_MS);
    return () => clearTimeout(timer);
  }, [tab]);
  return null;
}
