"use client";

import { useState } from "react";

/**
 * Opens and closes its content by height (see `.collapse-rows` in globals.css).
 * The content is built the first time it opens and then kept, out of reach
 * while closed, so closing can be shown too.
 */
export function Collapse({ open, children }: { open: boolean; children: React.ReactNode }) {
  const [built, setBuilt] = useState(open);
  if (open && !built) setBuilt(true);
  if (!built) return null;
  return (
    <div className="collapse-rows" data-open={open} inert={!open}>
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}
