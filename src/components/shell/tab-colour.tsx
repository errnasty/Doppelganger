"use client";

import { useLayoutEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { tabFor } from "@/components/shell/nav";

/** Changing it restyles everything, so only when it's another tab, and before the new page is drawn (page-transition.tsx). */
export function colourFor(tab: string) {
  const page = document.documentElement;
  if (page.getAttribute("data-tab") !== tab) page.setAttribute("data-tab", tab);
}

/**
 * Tells <html> which tab is open, which gives the page that tab's colour
 * (preferences.css). On <html>, so that windows and menus drawn outside the
 * page have it too. The script does it before the first paint.
 */
export function TabColour({ nonce }: { nonce?: string }) {
  const tab = tabFor(usePathname())?.id ?? "";
  const [first] = useState(tab);
  useLayoutEffect(() => colourFor(tab), [tab]);
  useLayoutEffect(() => () => document.documentElement.removeAttribute("data-tab"), []);
  return <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: `document.documentElement.setAttribute("data-tab","${first}")` }} />;
}
