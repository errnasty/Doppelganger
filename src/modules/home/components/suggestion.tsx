"use client";

import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { tabFor } from "@/components/shell/nav";
import { SymbolArt } from "@/components/symbols/symbol-art";
import type { Suggestion as Item } from "@/modules/home/lib/suggest";

/** One thing worth doing now, in the colour of the tab it's done in. "Something else" goes to the next, and round again. */
export function Suggestion({ items }: { items: Item[] }) {
  const [at, setAt] = useState(0);
  const item = items[at % items.length];
  return (
    <section
      aria-label="Suggestion"
      data-tab={tabFor(item.href.split("?")[0])?.id ?? "home"}
      className="tinted relative isolate flex flex-col items-start gap-3 overflow-hidden rounded-xl p-4 transition-colors"
    >
      <SymbolArt art={{ kind: "patch" }} once="suggestion" className="absolute bottom-0 right-0 -z-10 h-full !w-20" />
      <div aria-live="polite">
        <div key={item.id} className={at > 0 ? "motion-safe:animate-page-in" : undefined}>
          <Heading level={2} className="text-balance !text-xl !leading-snug lg:!text-2xl">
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
