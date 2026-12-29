"use client";

import Link from "next/link";
import { useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { buzz } from "@/lib/ui/motion";
import { wording, type KeptOffer } from "@/modules/mind/lib/ai/ask/offers";

/**
 * Something Ask offers to do. Nothing happens until the button is tapped, and
 * the card then says so for good, with a way to what was saved.
 */
export function OfferCard({
  offer,
  ready,
  onAccept,
  onDecline,
}: {
  offer: KeptOffer;
  /** The answer it came with is finished. */
  ready: boolean;
  /** Resolves to what went wrong, if anything did. */
  onAccept: () => Promise<string | null>;
  onDecline: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { title, detail, go, done } = wording(offer);
  const risky = offer.action === "delete";

  async function accept() {
    setBusy(true);
    setProblem(null);
    const wrong = await onAccept();
    setBusy(false);
    if (wrong) setProblem(wrong);
    else buzz();
  }

  if (offer.settled) {
    return (
      <div role="status" className="flex items-center gap-2 rounded-lg border border-border px-3 py-2.5 text-sm text-muted-foreground">
        {offer.settled === "done" && <Check aria-hidden className="h-4 w-4 shrink-0 text-brand" />}
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          {offer.settled === "done" ? done : "Not now"}: {title}
        </span>
        {offer.settled === "done" && offer.href && (
          <Link href={offer.href} className="tap-area shrink-0 font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-current">
            Open
          </Link>
        )}
      </div>
    );
  }
  return (
    <div role="group" aria-label={`${go}: ${title}`} className="rounded-lg border border-border bg-card p-4">
      <p className="font-medium [overflow-wrap:anywhere]">{title}</p>
      {detail && <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground [overflow-wrap:anywhere]">{detail}</p>}
      {problem && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {problem}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant={risky ? "destructive" : "brand"} disabled={!ready || busy} onClick={() => void accept()}>
          {busy && <Spinner className="h-3.5 w-3.5" />}
          {busy && (offer.action === "plan" || offer.action === "cards") ? "Writing it, about half a minute" : go}
        </Button>
        <Button size="sm" variant="ghost" disabled={!ready || busy} onClick={onDecline}>
          Not now
        </Button>
      </div>
    </div>
  );
}
