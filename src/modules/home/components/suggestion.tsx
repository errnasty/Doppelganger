"use client";

import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import type { Suggestion as Item } from "@/modules/home/lib/suggest";

/** One thing worth doing now. "Something else" goes to the next, and round again. */
export function Suggestion({ items }: { items: Item[] }) {
  const [at, setAt] = useState(0);
  const item = items[at % items.length];
  return (
    <section aria-label="Suggestion" className="flex flex-col items-start gap-3">
      <div aria-live="polite">
        <div key={item.id} className={at > 0 ? "motion-safe:animate-page-in" : undefined}>
          <Heading level={2} className="text-balance !text-2xl !leading-snug">
            {item.text}
          </Heading>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button label={item.action} variant="primary" href={item.href} />
        {items.length > 1 && <Button label="Something else" variant="ghost" onClick={() => setAt(at + 1)} />}
      </div>
    </section>
  );
}
