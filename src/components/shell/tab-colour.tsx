"use client";

import { useLayoutEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { tabFor } from "@/components/shell/nav";

/**
 * Tells <html> which tab is open, which gives the page that tab's colour
 * (preferences.css). On <html>, so that windows and menus drawn outside the
 * page have it too. The script does it before the first paint.
 */
export function TabColour() {
  const tab = tabFor(usePathname())?.id ?? "";
  const [first] = useState(tab);
  useLayoutEffect(() => {
    const page = document.documentElement;
    page.setAttribute("data-tab", tab);
    return () => page.removeAttribute("data-tab");
  }, [tab]);
  return <script dangerouslySetInnerHTML={{ __html: `document.documentElement.setAttribute("data-tab","${first}")` }} />;
}
