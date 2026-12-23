"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

/** Enough for a server that takes its time, and an end for one that never settles. */
const TRIES = 4;

/**
 * Put on a screen that opened without Body's latest, because its server was
 * asleep. Waits for the answers already on their way and then draws the screen
 * again in place, so nothing jumps and nothing typed is lost. `asked` is when
 * the screen was drawn: drawn late again, it asks again.
 */
export function WhenBodyWakes({ asked }: { asked: number }) {
  const router = useRouter();
  const tries = useRef(0);
  useEffect(() => {
    if (tries.current++ >= TRIES) return;
    const stop = new AbortController();
    fetch("/api/body/awake", { signal: stop.signal, cache: "no-store" })
      .then((res) => res.ok && router.refresh())
      // Left the screen, or no connection: coming back asks again.
      .catch(() => {});
    return () => stop.abort();
  }, [asked, router]);
  return null;
}
