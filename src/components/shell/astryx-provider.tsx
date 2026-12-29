"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useTheme } from "@/lib/preferences/react";
import { quietSearch } from "@/components/shell/quiet-search";
import { LinkPendingReporter } from "@/components/shell/route-progress";
import { LinkProvider } from "@astryxdesign/core/Link";
import { Theme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";

/** Next's link, which also starts the loading line at the top when a page is slow. */
function AppLink({ children, ...props }: React.ComponentProps<typeof Link>) {
  return (
    <Link {...props}>
      {children}
      <LinkPendingReporter />
    </Link>
  );
}

/**
 * Astryx for the signed-in app: its neutral theme, recoloured from the app's
 * palette in astryx-theme.css, with links going through Next's router.
 *
 * The server can't know the mode, so in development React notes that this
 * element's attributes differ. That's harmless: astryx-theme.css picks light or
 * dark from the page. Passing "system" instead makes every start slower, as
 * Astryx then reads the page's colours and draws again.
 */
export function AstryxProvider({ children }: { children: React.ReactNode }) {
  const { resolvedTheme } = useTheme();
  useEffect(quietSearch, []);
  return (
    <Theme
      theme={neutralTheme}
      mode={resolvedTheme === "dark" || resolvedTheme === "light" ? resolvedTheme : "system"}
    >
      <LinkProvider component={AppLink}>{children}</LinkProvider>
    </Theme>
  );
}
