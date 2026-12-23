"use client";

import { Lightbulb, X } from "lucide-react";
import { HINTS, type HintId } from "@/lib/start/state";
import { cn } from "@/lib/utils";
import { useHint } from "./provider";

/** One tip in the page itself, for people who are still finding their way. Closed once, it never comes back. */
export function Hint({ id, className }: { id: HintId; className?: string }) {
  const { shown, close } = useHint(id);
  if (!shown) return null;
  return (
    <aside
      aria-label="Tip"
      className={cn(
        "flex items-start gap-3 rounded-lg bg-muted px-3 py-2.5 text-sm [font-family:var(--app-font-ui)]",
        className,
      )}
    >
      <Lightbulb aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
      <p className="min-w-0 flex-1 leading-snug">{HINTS[id]}</p>
      <button type="button" aria-label="Close this tip" onClick={close} className="tap-area shrink-0 rounded text-muted-foreground hover:text-foreground">
        <X aria-hidden className="h-4 w-4" />
      </button>
    </aside>
  );
}
