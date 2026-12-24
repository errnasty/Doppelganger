"use client";

import { useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { MousePointerClick } from "lucide-react";
import { Text } from "@astryxdesign/core/Text";

/** Wide enough for a list and what's open in it. The `xl:` classes below say the same. */
const WIDE = "(min-width: 1280px)";

/**
 * A list, and on a wide screen what was picked from it beside it. The rows are
 * ordinary links to `base`/id: here a click opens them at `?open=id` instead,
 * and the list stays where it was. A narrow screen goes to the row's own page.
 */
export function Beside({
  base,
  open,
  what,
  detail,
  children,
}: {
  base: string;
  /** The id of the one that's open. */
  open: string | undefined;
  /** What a row is, e.g. "payment". */
  what: string;
  /** Null when there is nothing to pick from. */
  detail: React.ReactNode;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const list = useRef<HTMLDivElement>(null);
  const pane = useRef<HTMLElement>(null);
  const byKeys = useRef(false);

  // Made narrow, or a link from a computer opened on a phone.
  useEffect(() => {
    if (!open) return;
    const wide = matchMedia(WIDE);
    const check = () => {
      if (!wide.matches) router.replace(`${base}/${open}`);
    };
    check();
    wide.addEventListener("change", check);
    return () => wide.removeEventListener("change", check);
  }, [base, open, router]);

  // After every draw: the rows may be new ones.
  useEffect(() => {
    if (!open) return;
    const row = list.current?.querySelector(`a[href="${base}/${CSS.escape(open)}"]`);
    row?.setAttribute("aria-current", "true");
    return () => row?.removeAttribute("aria-current");
  });

  const last = useRef(open);
  useEffect(() => {
    if (byKeys.current && open) pane.current?.focus();
    // Closed from inside: back to the row it came from.
    if (!open && last.current && (document.activeElement === document.body || !document.activeElement?.isConnected))
      list.current?.querySelector<HTMLElement>(`a[href="${base}/${CSS.escape(last.current)}"]`)?.focus({ preventScroll: true });
    byKeys.current = false;
    last.current = open;
  }, [base, open]);

  function pick(e: React.MouseEvent) {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !matchMedia(WIDE).matches) return;
    const link = (e.target as Element).closest<HTMLAnchorElement>("a[href]");
    const path = link?.getAttribute("href") ?? "";
    const id = path.startsWith(`${base}/`) ? path.slice(base.length + 1) : "";
    if (!link || !/^(\d+|[0-9a-f-]{36})$/i.test(id)) return;
    e.preventDefault();
    e.stopPropagation();
    // A press of Enter arrives as a click with no count.
    byKeys.current = e.detail === 0 && link.matches(":focus-visible");
    const next = new URLSearchParams(params);
    next.set("open", id);
    router.push(`${base}?${next}`, { scroll: false });
  }

  return (
    <div className="flex h-full">
      <div ref={list} data-beside onClickCapture={pick} className="min-w-0 flex-1">
        {children}
      </div>
      {detail !== null && (
        <aside
          ref={pane}
          tabIndex={-1}
          aria-label={`Open ${what}`}
          className="hidden w-[46%] shrink-0 border-l border-border outline-none xl:block"
        >
          {open ? (
            <div key={open} className="h-full motion-safe:animate-appear">
              {detail}
            </div>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center text-muted-foreground">
              <MousePointerClick aria-hidden className="h-6 w-6" />
              <Text color="secondary">Pick a {what} to open it here.</Text>
            </div>
          )}
        </aside>
      )}
    </div>
  );
}
