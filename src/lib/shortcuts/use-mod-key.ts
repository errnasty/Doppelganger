"use client";

import { useEffect, useState } from "react";

/** ⌘ on a Mac, Ctrl elsewhere. Known only after mount, to match what the server drew. */
export function useModKey() {
  const [mod, setMod] = useState("⌘");
  useEffect(() => {
    setMod(/mac|iphone|ipad|ipod/i.test(navigator.userAgent) ? "⌘" : "Ctrl");
  }, []);
  return mod;
}
