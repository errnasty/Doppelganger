import { isStillHere, ownStorage } from "@/lib/settings";

// Offline flashcard-grade queue, one for each person. Grades are tiny, and each
// has its own id so that one sent twice counts once, so localStorage is
// enough — no Dexie schema bump needed. Flushed on reconnect / next mount.

const KEY = "review.pendingGrades.v1";

export type PendingGrade = { id: string; quality: number; at: string; seconds?: number; reviewId?: string };

function read(): PendingGrade[] {
  try {
    const raw = ownStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as PendingGrade[]) : [];
  } catch {
    return [];
  }
}

function write(grades: PendingGrade[]): void {
  try {
    if (grades.length === 0) ownStorage.removeItem(KEY);
    else ownStorage.setItem(KEY, JSON.stringify(grades));
  } catch {
    // quota — drop silently; the card will simply come due again
  }
}

export function enqueueGrade(id: string, quality: number, reviewId: string, seconds?: number): void {
  write([...read(), { id, quality, seconds, reviewId, at: new Date().toISOString() }]);
}

export function pendingGradeCount(): number {
  return read().length;
}

const same = (a: PendingGrade, b: PendingGrade) => a.id === b.id && a.at === b.at && a.reviewId === b.reviewId;
let flushing: Promise<number> | null = null;

/**
 * Replay queued grades in order through `gradeFn`. Stops at the first network
 * failure (still offline) keeping the remainder queued, and once someone else
 * is signed in, as the grades would be sent in their name; drops grades the
 * server explicitly rejects (card deleted, invalid) so they can't wedge the
 * queue forever. Returns how many synced. A second call joins the first.
 */
export function flushGrades(
  gradeFn: (g: {
    id: string;
    quality: number;
    seconds?: number;
    reviewedAt: string;
    reviewId?: string;
  }) => Promise<{ ok: boolean }>,
): Promise<number> {
  const run = async () => {
    let synced = 0;
    for (let g = read()[0]; g && isStillHere(); g = read()[0]) {
      const sent = g;
      try {
        await gradeFn({ id: g.id, quality: g.quality, seconds: g.seconds, reviewedAt: g.at, reviewId: g.reviewId });
        synced++;
      } catch {
        break; // network — retry on next flush
      }
      // Read again: more can have been graded meanwhile.
      write(read().filter((other) => !same(other, sent)));
    }
    return synced;
  };
  return (flushing ??= run().finally(() => (flushing = null)));
}
