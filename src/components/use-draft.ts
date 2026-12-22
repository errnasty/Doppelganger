"use client";

import { useEffect, useRef } from "react";
import { dropDraft, keepDraft, readDraft } from "@/lib/ui/drafts";

/**
 * Keeps `value` as the form's draft while it is typed, and hands back what was
 * left last time once, on opening. Pass null when there is nothing worth keeping.
 */
export function useDraft<T>(form: string, value: T | null, restore: (draft: T) => void, enabled = true) {
  const text = value === null ? null : JSON.stringify(value);
  const opened = useRef(false);
  useEffect(() => {
    if (!enabled) return;
    if (!opened.current) {
      opened.current = true;
      const draft = readDraft<T>(form);
      if (draft !== null) restore(draft);
      return;
    }
    if (text === null) dropDraft(form);
    else keepDraft(form, JSON.parse(text));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `restore` runs once, on opening
  }, [form, text, enabled]);
}
