"use client";

import { useState } from "react";
import { useSave } from "@/components/use-save";
import { closeSample, openSample } from "@/modules/start/actions";

/**
 * In and out of the sample data. Both end with a full page load: everything on
 * screen, and everything this browser has kept ready, belongs to the other account.
 */
export function useSample() {
  const { error, pending, save } = useSave();
  const [leaving, setLeaving] = useState(false);
  const go = (work: typeof openSample, to: string) =>
    save(work, () => {
      // Stays busy until the next page is there.
      setLeaving(true);
      window.location.assign(to);
    });
  return {
    error,
    busy: pending || leaving,
    open: () => go(openSample, "/home"),
    // On to their first own step; whoever has taken it already is sent Home from there.
    close: () => go(closeSample, "/welcome?own=1"),
  };
}
