"use client";

import Link from "next/link";
import { homeShortcuts, type HomeShortcut } from "@/components/shell/home-shortcuts";
import type { TabId } from "@/components/shell/nav";
import { usePreferences } from "@/lib/preferences/react";

const TILE = "group flex w-full flex-col items-center gap-1.5 rounded-lg py-1 text-center text-xs leading-tight outline-offset-4";

/** The screens and actions someone picked, one tap away. */
export function Shortcuts({ unavailable }: { unavailable: readonly TabId[] }) {
  const { shortcuts } = usePreferences("home");
  const tiles = homeShortcuts(shortcuts, unavailable);
  if (!tiles.length) return null;
  return (
    <nav aria-label="Shortcuts">
      <ul className="grid grid-cols-4 gap-x-2 gap-y-4">
        {tiles.map((s) => (
          <li key={s.id}>
            {"href" in s ? (
              <Link href={s.href} className={TILE}>
                <Face shortcut={s} />
              </Link>
            ) : (
              <button type="button" className={TILE} onClick={() => window.dispatchEvent(new CustomEvent(s.event))}>
                <Face shortcut={s} />
              </button>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Face({ shortcut: { icon: Icon, label } }: { shortcut: HomeShortcut }) {
  return (
    <>
      <span className="flex h-12 w-12 items-center justify-center rounded-lg border border-border bg-card transition-colors group-hover:bg-accent">
        <Icon aria-hidden className="h-5 w-5" />
      </span>
      {label}
    </>
  );
}
