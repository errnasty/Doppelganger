import { z } from "zod";

const DAY_MS = 86_400_000;

/** Time read on one item on one day, as the browser reports it. */
export const ReadingEntrySchema = z.object({
  kind: z.enum(["article", "directory_item"]),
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
