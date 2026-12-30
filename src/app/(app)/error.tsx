"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { RefreshCw } from "lucide-react";
import { CopyDetails } from "@/components/copy-details";
import { useRecovery } from "@/components/use-recovery";
import { openFeedback } from "@/lib/feedback/open";
import { detailsHere, reportFromBrowser, type Known } from "@/lib/problems/browser";

const WORDS = {
  updated: {
    title: "A new version is available",
    text: "This tab was open while the app updated, so part of it could no longer load. Reloading picks up the new version — your data is untouched.",
  },
  offline: {
    title: "You're offline",
    text: "This screen hasn't been opened on this device since the last update, so it needs a connection. It opens by itself once you're back online.",
  },
  cut: {
    title: "The connection dropped",
    text: "This page only arrived in part. Anything you just saved is safe. It opens again by itself once you're back online.",
  },
  fault: {
    title: "Something went wrong",
    text: "This page couldn't be shown. Your data is safe. Try again; if it keeps happening, report it.",
  },
};

/**
 * Route-level error boundary for the authenticated app. Catches render/runtime
 * errors in any (app) page and offers recovery instead of a blank crash.
 *
 * `reset()` re-renders the same tree from what is already loaded, which fixes a
 * transient error and cannot possibly fix code or a reply that never arrived.
 * Several heavy views are loaded the moment you first open one, perhaps long
 * after a deploy replaced their files. Those reload by themselves: see
 * use-recovery.ts.
 */
export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [code, setCode] = useState(error.digest ?? null);
  const [known, setKnown] = useState<Known | null>(null);
  const why = useRecovery(error);
  const words = WORDS[why ?? "fault"];

  useEffect(() => {
    if (why) return console.warn("Opening a page:", error.message);
    console.error("App route error:", error);
    setCode(reportFromBrowser("Opening a page", error, setKnown) ?? error.digest ?? null);
  }, [error, why]);

  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
      <div>
        <h2 className="text-lg font-semibold">
          {words.title}
        </h2>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">
          {words.text}
        </p>
        {known && <p className="mt-2 text-sm">{known.message}</p>}
        {!why && code && <p className="mt-2 text-xs text-muted-foreground">Reference {code}</p>}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={why ? () => window.location.reload() : reset} size="sm">
          <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
          {why ? "Reload" : "Try again"}
        </Button>
        {!why && code && (
          <Button size="sm" variant="outline" onClick={() => openFeedback({ kind: "bug", code })}>
            Report it
          </Button>
        )}
        {!why && code && <CopyDetails text={() => detailsHere("Opening a page", error, code, known)} />}
      </div>
    </div>
  );
}
