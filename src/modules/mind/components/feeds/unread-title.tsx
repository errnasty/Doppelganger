"use client";

import { useEffect } from "react";

const BASE = "Feeds · Doppelgänger";

export function UnreadTitle({ count }: { count: number }) {
  useEffect(() => {
    document.title = count > 0 ? `(${count.toLocaleString("en-GB")}) ${BASE}` : BASE;
  }, [count]);
  return null;
}
