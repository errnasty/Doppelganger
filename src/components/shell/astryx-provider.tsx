"use client";

import Link from "next/link";
import { useTheme } from "next-themes";
import { LinkProvider } from "@astryxdesign/core/Link";
import { Theme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";

/**
 * Astryx for the signed-in app: its neutral theme, recoloured from the app's
 * palette in astryx-theme.css, with links going through Next's router.
 */
export function AstryxProvider({ children }: { children: React.ReactNode }) {
  const { resolvedTheme } = useTheme();
  return (
    <Theme
      theme={neutralTheme}
      mode={resolvedTheme === "dark" || resolvedTheme === "light" ? resolvedTheme : "system"}
    >
      <LinkProvider component={Link}>{children}</LinkProvider>
    </Theme>
  );
}
