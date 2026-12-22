"use client";

import { useEffect, useRef } from "react";

/** For a strip that scrolls sideways: brings its current link or button to the middle. */
export function useKeepInView<T extends HTMLElement>(current: string | undefined) {
  const strip = useRef<T>(null);
  useEffect(() => {
    const box = strip.current;
    const item = box?.querySelector('[aria-current="page"]');
    if (!box || !item) return;
    const a = box.getBoundingClientRect();
    const b = item.getBoundingClientRect();
    box.scrollLeft += b.left - a.left - (a.width - b.width) / 2;
  }, [current]);
  return strip;
}
