"use client";

import { useEffect } from "react";
import { saveBodySettings } from "@/modules/body/actions";

/** Tells Vitals which timezone this person's days run in, when it has changed. */
export function TimezoneSync({ saved }: { saved: string }) {
  useEffect(() => {
    const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (here && here !== saved) {
      saveBodySettings({ timezone: here }).catch((err) => console.error("timezone:", err));
    }
  }, [saved]);
  return null;
}
