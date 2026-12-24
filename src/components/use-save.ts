"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { headFor } from "@/components/use-recovery";
import { buzz } from "@/lib/ui/motion";
import { explainFailure } from "@/lib/problems/browser";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

/** Runs an action, keeps its error to show, and goes to `next`, or to where `next` says, when it worked. `quiet` saves without a tap in the hand. */
export function useSave() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  function save<T>(work: () => Promise<Result<T>>, next?: string | ((data: T) => string | void), { quiet = false } = {}) {
    startTransition(async () => {
      setError(null);
      const result = await work().catch((err) => ({ ok: false as const, error: explainFailure("Saving", err) }));
      if (!result.ok) return setError(result.error);
      if (!quiet) buzz();
      const href = typeof next === "function" ? next(result.data) : next;
      if (!href) return;
      headFor(href);
      router.push(href);
    });
  }
  return { error, pending, save, setError };
}
