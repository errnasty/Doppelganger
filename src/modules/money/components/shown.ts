"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";

// Whether net worth and balances are on show, kept while someone looks at a
// month and then a year. They start hidden each time the app is opened, and go
// back to that when it's left.
let open = false;
const listening = new Set<() => void>();

function show(next: boolean) {
  open = next;
  listening.forEach((tell) => tell());
}
const listen = (tell: () => void) => {
  listening.add(tell);
  return () => void listening.delete(tell);
};

export function useShown() {
  const shown = useSyncExternalStore(listen, () => open, () => false);
  useEffect(() => {
    const leave = () => document.visibilityState === "hidden" && show(false);
    document.addEventListener("visibilitychange", leave);
    return () => document.removeEventListener("visibilitychange", leave);
  }, []);
  return { shown, toggle: useCallback(() => show(!open), []) };
}
