import { z } from "zod";

const DAY_MS = 86_400_000;

/** The Daily Brief and the list of news are read as a whole: they are always the same item. */
export const WHOLE = {
  brief: { id: "b81ef000-0000-4000-8000-000000000001", title: "Daily Brief" },
  feeds: { id: "feed5000-0000-4000-8000-000000000002", title: "Feeds" },
} as const;

/** Time read on one item on one day, as the browser reports it. */
export const ReadingEntrySchema = z.object({
  kind: z.enum(["article", "directory_item", "brief", "feeds"]),
  id: z.string().uuid(),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  seconds: z.number().int().min(1).max(86_400),
});

export type ReadingEntry = z.infer<typeof ReadingEntrySchema>;

export const ReadingReportSchema = z.object({
  entries: z.array(ReadingEntrySchema).min(1).max(50),
});

/**
 * Whether a reported day is believable: a real date, no later than tomorrow in
 * UTC (the furthest-ahead time zone) and at most 30 days back (a long offline
 * spell).
 */
export function isPlausibleDay(day: string, now: Date): boolean {
  const t = Date.parse(`${day}T00:00:00Z`);
  if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== day) return false;
  return t <= now.getTime() + DAY_MS && t >= now.getTime() - 31 * DAY_MS;
}
