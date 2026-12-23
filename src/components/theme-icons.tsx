"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { useTheme } from "@/lib/preferences/react";
import { iconTheme, KEPT_ICON_KEY, themedAddress, type IconTheme } from "@/lib/ui/theme-icons";

/**
 * White icon in the light theme, black in the dark one.
 *
 * The page arrives with both, each for the phone's own setting. Once the app's
 * theme is known, all of them become that one, so a theme picked in Settings
 * counts as well. A browser tab follows at once. A home screen takes whichever
 * is set at the moment the app is added, and no phone changes it afterwards.
 */
export function ThemeIcons() {
  const { resolvedTheme } = useTheme();
  // Next.js can write its own tags again when the page changes.
  const pathname = usePathname();

  React.useEffect(() => {
    if (resolvedTheme !== "light" && resolvedTheme !== "dark") return;
    const theme: IconTheme = resolvedTheme;
    const installed = matchMedia("(display-mode: standalone)").matches;
    const keep = () => {
      try {
        localStorage.setItem(KEPT_ICON_KEY, theme);
      } catch {}
    };
    let kept: string | null = null;
    try {
      kept = localStorage.getItem(KEPT_ICON_KEY);
    } catch {}
    if (installed && !kept) keep();

    const apply = () => {
      for (const link of document.querySelectorAll<HTMLLinkElement>('link[rel="icon"], link[rel="apple-touch-icon"], link[rel="manifest"]')) {
        const wanted = link.rel === "manifest" ? iconTheme(theme, installed, kept) : theme;
        const now = link.getAttribute("href") ?? "";
        const next = themedAddress(now, wanted);
        if (next !== now) link.setAttribute("href", next);
      }
    };
    apply();
    const watch = new MutationObserver(apply);
    watch.observe(document.head, { childList: true });
    window.addEventListener("appinstalled", keep);
    return () => {
      watch.disconnect();
      window.removeEventListener("appinstalled", keep);
    };
  }, [resolvedTheme, pathname]);

  return null;
}
