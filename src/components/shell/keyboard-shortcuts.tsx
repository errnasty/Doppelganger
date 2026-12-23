"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Keyboard } from "lucide-react";
import { KeyCaps } from "@/components/shell/key-caps";
import { tabFor, type TabId } from "@/components/shell/nav";
import { Dialog, DialogOverlay, DialogPortal } from "@/components/ui/dialog";
import { DENSITIES, RANGES } from "@/lib/preferences/schema";
import { usePreferences } from "@/lib/preferences/react";
import { readPreferences, setPreferences } from "@/lib/preferences/store";
import { resolveMode } from "@/lib/preferences/look";
import type { Handlers } from "@/lib/shortcuts/dispatch";
import { useShortcutKeys, useShortcuts } from "@/lib/shortcuts/react";
import { FIXED, keysFor, SHORTCUTS, type Shortcut } from "@/lib/shortcuts/registry";

const tell = (event: string) => () => window.dispatchEvent(new CustomEvent(event));
const resizeText = (steps: number) => () =>
  setPreferences("appearance", { textSize: readPreferences().appearance.textSize + steps * RANGES.textSize.step });

/** Always mounted: listens for every shortcut, and does the ones that work anywhere. */
export function GlobalShortcuts({ hidden }: { hidden: TabId[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  useShortcutKeys();

  const screens: Handlers = {};
  for (const s of SHORTCUTS as readonly Shortcut[]) {
    if (s.href && !hidden.some((t) => t === tabFor(s.href!)?.id)) screens[s.id as keyof Handlers] = () => router.push(s.href!);
  }
  useShortcuts({
    ...screens,
    search: tell("toggle-command-palette"),
    "new-note": tell("open-quick-capture"),
    shortcuts: () => setOpen((v) => !v),
    settings: () => router.push("/settings"),
    sidebar: () => setPreferences("layout", { sidebarCollapsed: !readPreferences().layout.sidebarCollapsed }),
    theme: () => setPreferences("appearance", { mode: resolveMode(readPreferences().appearance.mode) === "dark" ? "light" : "dark" }),
    density: () => {
      const { density } = readPreferences().appearance;
      setPreferences("appearance", { density: DENSITIES[(DENSITIES.indexOf(density) + 1) % DENSITIES.length] });
    },
    "text-larger": resizeText(1),
    "text-smaller": resizeText(-1),
  });

  return <ShortcutsDialog open={open} onOpenChange={setOpen} hidden={hidden} />;
}

function ShortcutsDialog({ open, onOpenChange, hidden }: { open: boolean; onOpenChange: (v: boolean) => void; hidden: TabId[] }) {
  const { keys: own } = usePreferences("shortcuts");
  // What's switched off isn't worth reading past.
  const live = (SHORTCUTS as readonly Shortcut[])
    .filter((s) => !s.href || !hidden.some((t) => t === tabFor(s.href!)?.id))
    .map((s) => ({ ...s, now: keysFor(s, own) }))
    .filter((s) => s.now.length);
  const groups = [...new Set([...live.map((s) => s.group), ...FIXED.map((f) => f.group)])];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed left-[50%] top-[50%] z-50 flex max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg translate-x-[-50%] translate-y-[-50%] flex-col rounded-xl border border-border bg-background p-5 shadow-2xl data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          <DialogPrimitive.Title className="mb-4 flex items-center gap-2 text-base font-semibold">
            <Keyboard className="h-4 w-4" /> Keyboard shortcuts
          </DialogPrimitive.Title>
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto" tabIndex={0} role="group" aria-label="All shortcuts">
            {groups.map((group) => (
              <div key={group}>
                <h3 className="mb-2 text-xs font-semibold text-muted-foreground">{group}</h3>
                <ul className="space-y-1.5">
                  {live
                    .filter((s) => s.group === group)
                    .map((s) => (
                      <Line key={s.id} label={s.label} keys={s.now} />
                    ))}
                  {FIXED.filter((f) => f.group === group).flatMap((f) => f.items.map((i) => <Line key={i.keys} label={i.label} keys={[i.keys]} />))}
                </ul>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            <Link href="/settings?section=shortcuts" onClick={() => onOpenChange(false)} className="underline underline-offset-2">
              Change these in Settings
            </Link>
          </p>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}

function Line({ label, keys }: { label: string; keys: readonly string[] }) {
  return (
    <li className="flex items-center justify-between gap-4 text-sm">
      <span className="text-foreground/90">{label}</span>
      <span className="flex shrink-0 items-center gap-1.5 text-muted-foreground">
        {keys.map((k, i) => (
          <span key={k} className="flex items-center gap-1.5">
            {i > 0 && <span className="text-2xs">or</span>}
            <KeyCaps keys={k} />
          </span>
        ))}
      </span>
    </li>
  );
}
