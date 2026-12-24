import { scopedKey } from "@/lib/settings";
import { isConnectionLost } from "@/lib/ui/severed";

/**
 * Something typed but not saved yet, kept in this browser so that leaving the
 * screen or closing the app loses nothing. One per form and per signed-in person.
 */
const at = (form: string) => scopedKey(`draft.${form}.v1`);
const sentAt = (form: string) => scopedKey(`draft.${form}.sent.v1`);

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
    localStorage.removeItem(sentAt(form));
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

/**
 * Runs the save of a draft, and notes that it was sent until the answer is in.
 * A note that outlives the page means the connection went in between, so nobody
 * here knows whether it was stored: see `maybeStored`.
 */
export async function storing<T>(form: string, work: () => Promise<T>): Promise<T> {
  const note = (sent: boolean) => {
    try {
      if (sent) localStorage.setItem(sentAt(form), "1");
      else localStorage.removeItem(sentAt(form));
    } catch {
      // Storage is off, so there is no draft to be unsure about.
    }
  };
  note(true);
  try {
    const answer = await work();
    note(false);
    return answer;
  } catch (err) {
    if (!isConnectionLost(err)) note(false);
    throw err;
  }
}

export function maybeStored(form: string): boolean {
  try {
    return localStorage.getItem(sentAt(form)) !== null;
  } catch {
    return false;
  }
}
