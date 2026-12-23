"use client";

import { Button } from "@astryxdesign/core/Button";
import { useSample } from "./use-sample";

/** One line above every screen for as long as someone looks at sample data. */
export function SampleBar() {
  const { error, busy, close } = useSample();
  return (
    <aside
      aria-label="Sample data"
      className="flex min-h-11 shrink-0 items-center justify-between gap-3 border-b border-border bg-muted px-4 py-1 [font-family:var(--font-family-body)]"
    >
      <p role={error ? "alert" : undefined} className="min-w-0 text-sm">
        {error ?? (
          <>
            <span className="font-semibold">Sample data.</span>{" "}
            <span className="max-sm:sr-only">All of it is made up, so try anything.</span>
          </>
        )}
      </p>
      <Button label="Use my own data" variant="secondary" size="sm" isLoading={busy} onClick={close} />
    </aside>
  );
}
