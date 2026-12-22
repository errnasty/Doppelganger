"use client";

import { useEffect } from "react";
import { saveTimezoneAction } from "@/lib/profile/actions";

/** Keeps the saved timezone on the one this person is in, so "today" is theirs. */
export function TimezoneSync({ saved }: { saved: string }) {
  useEffect(() => {
    const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (here && here !== saved) {
      saveTimezoneAction(here).catch((err) => console.error("timezone:", err));
    }
  }, [saved]);
  return null;
}
