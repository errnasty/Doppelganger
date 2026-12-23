"use client";

import * as React from "react";
import { ThemeIcons } from "@/components/theme-icons";
import { ThemeProvider as NextThemesProvider, useTheme, type ThemeProviderProps } from "next-themes";

export function ThemeProvider({ children, ...props }: ThemeProviderProps) {
  return (
    <NextThemesProvider {...props}>
      <StatusBarColour />
      <ThemeIcons />
      {children}
    </NextThemesProvider>
  );
}

/** The phone's status bar follows the app's theme, also when it differs from the phone's. */
function StatusBarColour() {
  const { resolvedTheme } = useTheme();
  React.useEffect(() => {
    if (!resolvedTheme) return;
    for (const tag of document.querySelectorAll('meta[name="theme-color"]')) {
      tag.setAttribute("content", resolvedTheme === "dark" ? "#000000" : "#ffffff");
    }
  }, [resolvedTheme]);
  return null;
}
