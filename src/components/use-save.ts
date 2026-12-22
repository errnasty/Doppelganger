"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { explainFailure } from "@/lib/problems/browser";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

/** Runs an action, keeps its error to show, and goes to `next` when it worked. */
export function useSave() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  function save<T>(work: () => Promise<Result<T>>, next?: string | ((data: T) => void)) {
    startTransition(async () => {
      setError(null);
      const result = await work().catch((err) => ({ ok: false as const, error: explainFailure("Saving", err) }));
      if (!result.ok) setError(result.error);
      else if (typeof next === "string") router.push(next);
      else next?.(result.data);
    });
  }
  return { error, pending, save, setError };
}
