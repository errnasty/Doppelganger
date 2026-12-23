"use client";

import { useEffect, useRef } from "react";
import { useModKey } from "@/lib/shortcuts/use-mod-key";
import { usePreferences } from "@/lib/preferences/react";
import { readPreferences } from "@/lib/preferences/store";
import { Dispatcher, type Handlers } from "./dispatch";
import { keysFor, printed, SHORTCUTS, type ShortcutId } from "./registry";

const dispatcher = new Dispatcher(() => readPreferences().shortcuts.keys);

/** Fields take letters; open menus jump to an item by its first letter. */
function isTyping(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || target.closest('input, textarea, select, [role="menu"], [role="listbox"], [role="combobox"]') !== null;
}

/** Mounted once, in the app's frame. */
export function useShortcutKeys() {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.isComposing || e.defaultPrevented) return;
      if (dispatcher.press(e, isTyping(e.target), Date.now())) e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

/** What this screen does for its shortcuts, while it's enabled. */
export function useShortcuts(handlers: Handlers, enabled = true) {
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  const names = Object.keys(handlers).sort().join(" ");
  useEffect(() => {
    if (!enabled) return;
    const live = names.split(" ").map((name) => [name, () => latest.current[name as keyof Handlers]?.()]);
    return dispatcher.add(Object.fromEntries(live));
  }, [names, enabled]);
}

/** A shortcut's keys for a hint beside a button, such as "⌘K". Empty if it has none. */
export function useKeysFor(id: ShortcutId): string {
  const { keys: own } = usePreferences("shortcuts");
  const mod = useModKey();
  const [first] = keysFor(SHORTCUTS.find((s) => s.id === id)!, own);
  return first ? printed(first, mod).join(" ") : "";
}
