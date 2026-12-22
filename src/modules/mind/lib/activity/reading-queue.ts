// Reading time waiting to be saved, in localStorage so a train tunnel or a
// closed tab doesn't lose it. Keyed by day and item, so an hour offline is one
// entry per article rather than sixty.
import { getScopedItem, setScopedItem } from "@/lib/settings";
import type { ReadingEntry } from "./reading-entry";

const KEY = "reading.pending.v1";
const MAX_PER_REQUEST = 50;

/** The reader's own calendar day: "yesterday evening" must not become today in UTC. */
export function localDay(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Adds an entry, summing with one already waiting for the same item and day. */
export function mergeReading(queue: ReadingEntry[], entry: ReadingEntry): ReadingEntry[] {
  const i = queue.findIndex(
    (q) => q.kind === entry.kind && q.id === entry.id && q.day === entry.day,
  );
  if (i === -1) return [...queue, entry];
  return queue.map((q, n) => (n === i ? { ...q, seconds: q.seconds + entry.seconds } : q));
}

function read(): ReadingEntry[] {
  try {
    const parsed: unknown = JSON.parse(getScopedItem(KEY) ?? "[]");
    return Array.isArray(parsed) ? (parsed as ReadingEntry[]) : [];
  } catch {
    return [];
  }
}

function write(queue: ReadingEntry[]) {
  try {
    setScopedItem(KEY, JSON.stringify(queue));
  } catch {
    // Storage full or blocked: this minute isn't counted.
  }
}

export function queueReading(entry: Omit<ReadingEntry, "day">, now: Date) {
  write(mergeReading(read(), { ...entry, day: localDay(now) }));
}

let sending = false;

/**
 * Sends what's waiting. Entries leave the queue before the request and go back
 * if it fails, so time added meanwhile is neither lost nor sent twice.
 * `keepalive` lets the request outlive a page that is closing.
 */
export function sendReading() {
  if (sending || !navigator.onLine) return;
  const queue = read();
  if (queue.length === 0) return;
  const batch = queue.slice(0, MAX_PER_REQUEST);
  write(queue.slice(MAX_PER_REQUEST));
  sending = true;
  const putBack = () => write(batch.reduce(mergeReading, read()));
  fetch("/api/reading", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ entries: batch }),
    keepalive: true,
  })
    .then((res) => {
      // A 400 would fail the same way every time, so that batch is dropped.
      if (!res.ok && res.status !== 400) putBack();
    })
    .catch(putBack)
    .finally(() => {
      sending = false;
    });
}
