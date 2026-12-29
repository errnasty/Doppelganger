"use client";

import { type ReactNode } from "react";
import { useSearchParams } from "next/navigation";

/**
 * Feeds and Directory on a phone, one pane at a time: the list first, with its
 * folders one tap away ("← Folders" above the list opens `?folders=1`). The
 * step from the list to a reader is handled inside the content itself.
 */

/** What only the folders pane can show: itself, and the windows it opens. */
const FOLDERS = ["folders", "find", "fix"];

export function MobileShell({
  route,
  nav,
  children,
}: {
  route: "feeds" | "directory";
  nav: ReactNode;
  children: ReactNode;
}) {
  const sp = useSearchParams();
  const showContent = !FOLDERS.some((k) => sp.has(k));

  // `key` on the inner pane makes React remount on drill-down (folders→list,
  // list→reader) so the page-in transition replays — mobile navigation feels
  // like a deliberate page change instead of an abrupt content swap.
  return (
    <div className="h-full min-w-0 w-full overflow-hidden">
      {showContent ? (
        <div key="content" className="h-full motion-safe:animate-page-in">{children}</div>
      ) : (
        <div key="nav" className="h-full overflow-y-auto motion-safe:animate-page-in">
          <h1 className="sr-only">{route === "feeds" ? "Feeds" : "Directory"}</h1>
          {nav}
        </div>
      )}
    </div>
  );
}
