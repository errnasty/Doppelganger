"use client";

import { useKeysFor } from "@/lib/shortcuts/react";
import { printed, type ShortcutId } from "@/lib/shortcuts/registry";
import { useModKey } from "@/lib/shortcuts/use-mod-key";

const cap = "inline-flex min-w-5 items-center justify-center rounded border border-border bg-muted px-1.5 py-0.5 text-2xs font-medium";

/** Keys drawn as keys: "g h" as two of them. */
export function KeyCaps({ keys }: { keys: string }) {
  const mod = useModKey();
  return (
    <span className="inline-flex items-center gap-1">
      {printed(keys, mod).map((k, i) => (
        <kbd key={i} className={cap}>
          {k}
        </kbd>
      ))}
    </span>
  );
}

/** The key this person uses for something, or a dash if they took it off. */
export function KeyHint({ id }: { id: ShortcutId }) {
  return <kbd className={cap}>{useKeysFor(id) || "–"}</kbd>;
}
