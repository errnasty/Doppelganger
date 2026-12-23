"use client";

import { useEffect } from "react";
import { saveTimezoneAction } from "@/lib/profile/actions";
import { isConnectionLost } from "@/lib/ui/severed";

/** Keeps the saved timezone on the one this person is in, so "today" is theirs. */
export function TimezoneSync({ saved }: { saved: string }) {
  useEffect(() => {
    const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (here && here !== saved) {
      // Without a connection there's nothing to say: the next page tries again.
      saveTimezoneAction(here).catch((err) => isConnectionLost(err) || console.error("timezone:", err));
    }
  }, [saved]);
  return null;
}
