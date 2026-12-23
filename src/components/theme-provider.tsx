"use client";

import * as React from "react";
import { ThemeIcons } from "@/components/theme-icons";
import { PreferencesRoot, useAllPreferences, useTheme } from "@/lib/preferences/react";

/** Around every page: how the app looks, kept in step with the preferences. */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <PreferencesRoot>
      <StatusBarColour />
      <ThemeIcons />
      {children}
    </PreferencesRoot>
  );
}

/** The phone's status bar takes the app's background, whatever theme it's in. */
function StatusBarColour() {
  const { resolvedTheme } = useTheme();
  const { appearance } = useAllPreferences();
  React.useEffect(() => {
    if (!resolvedTheme) return;
    // The page's own value, so no colour is written down twice.
    const background = getComputedStyle(document.documentElement).getPropertyValue("--background").trim();
    for (const tag of document.querySelectorAll('meta[name="theme-color"]')) tag.setAttribute("content", `hsl(${background.replace(/ /g, ", ")})`);
  }, [resolvedTheme, appearance]);
  return null;
}
