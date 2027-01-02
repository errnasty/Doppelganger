"use client";

import { useEffect } from "react";
import { isStillHere } from "@/lib/settings";

/**
 * One browser has one person signed in. When that changes in another tab, this
 * page would still show the last one's things, and what is done on it would be
 * done as the next one. So it loads again, as whoever is signed in by now.
 */
export function SamePerson() {
  useEffect(() => {
    const check = () => {
      if (!isStillHere()) location.reload();
    };
    window.addEventListener("storage", check);
    // A page that was asleep, or kept for the back button, wasn't told.
    window.addEventListener("pageshow", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.removeEventListener("storage", check);
      window.removeEventListener("pageshow", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  return null;
}
