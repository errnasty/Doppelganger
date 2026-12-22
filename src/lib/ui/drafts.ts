import { scopedKey } from "@/lib/settings";

/**
 * Something typed but not saved yet, kept in this browser so that leaving the
 * screen or closing the app loses nothing. One per form and per signed-in person.
 */
const at = (form: string) => scopedKey(`draft.${form}.v1`);

export function keepDraft(form: string, draft: unknown) {
  try {
    localStorage.setItem(at(form), JSON.stringify(draft));
  } catch {
    // Storage is full or switched off: the form still saves as usual.
  }
}

export function dropDraft(form: string) {
  try {
    localStorage.removeItem(at(form));
  } catch {
    // Nothing was kept.
  }
}

export function readDraft<T>(form: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(at(form)) ?? "null") as T | null;
  } catch {
    return null;
  }
}
