"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { headFor } from "@/components/use-recovery";
import { buzz, isStill } from "@/lib/ui/motion";
import { explainFailure } from "@/lib/problems/browser";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

/** How long the tick is on the button before the page closes: enough to see it drawn. */
const TICK_MS = 380;
/** And on a page that stays. */
const TICK_STAYS_MS = 1400;

/**
 * Runs an action, keeps its error to show, and goes to `next`, or to where `next`
 * says, when it worked. `quiet` saves without a tap in the hand. `tick` is for a
 * `SaveButton`, which gets a moment to say so first.
 */
export function useSave() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();
  function save<T>(
    work: () => Promise<Result<T>>,
    next?: string | ((data: T) => string | void),
    { quiet = false, tick = false } = {},
  ) {
    startTransition(async () => {
      setError(null);
      const result = await work().catch((err) => ({ ok: false as const, error: explainFailure("Saving", err) }));
      if (!result.ok) return setError(result.error);
      if (!quiet) buzz();
      const href = typeof next === "function" ? next(result.data) : next;
      if (href) headFor(href);
      if (tick && (href || !next)) {
        setSaved(true);
        setTimeout(() => setSaved(false), TICK_STAYS_MS);
        if (href && !isStill()) {
          // The page to come is fetched meanwhile, so the tick costs no time.
          router.prefetch(href, { kind: "full" } as Parameters<typeof router.prefetch>[1]);
          await new Promise((resolve) => setTimeout(resolve, TICK_MS));
        }
      }
      if (href) router.push(href);
    });
  }
  return { error, pending, saved, save, setError };
}
