/** Either every so many minutes, or once a day at a time in UTC. */
type When = { everyMinutes: number } | { at: string };

/**
 * The app runs these itself. GitHub's schedules skipped most turns: an hourly
 * one ran about three times a day, which is no use to an evening reminder.
 */
export const JOBS = [
  { path: "/api/cron/checkin", everyMinutes: 5 },
  { path: "/api/cron/messages", everyMinutes: 5 },
  { path: "/api/cron/training", everyMinutes: 30 },
  { path: "/api/cron/sync-feeds", everyMinutes: 120 },
  { path: "/api/cron/trending", everyMinutes: 60 },
  { path: "/api/embeddings/cron-backfill", everyMinutes: 360 },
  // Mid-afternoon in Singapore, after the US market's day has closed at the brokers.
  { path: "/api/cron/money", at: "06:40" },
  // 22:50 in Singapore.
  { path: "/api/cron/snapshot", at: "14:50" },
] as const satisfies ({ path: string } & When)[];
export type JobPath = (typeof JOBS)[number]["path"];
export type Job = { path: JobPath } & When;

/**
 * Jobs that wait for each other. The reminder shouldn't wait for a long feed
 * sync or for Body's server to wake, and neither should the two that only come round once a day. The training plan
 * waits for an AI, so it goes by itself too.
 */
export const LANES: Job[][] = [
  JOBS.filter((j) => j.path === "/api/cron/checkin"),
  JOBS.filter((j) => j.path === "/api/cron/messages"),
  JOBS.filter((j) => j.path === "/api/cron/training"),
  JOBS.filter((j) => "at" in j),
  JOBS.filter((j) => "everyMinutes" in j && j.everyMinutes > 30),
];

/** A turn that failed or was cut off is tried again after 10 minutes, then 30, 90 and 270. */
export const TRIES = 5;
export const FIRST_RETRY_MINUTES = 10;

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** When the job's latest turn began. */
export function turnOf(job: When, now: Date): Date {
  if ("everyMinutes" in job) {
    const length = job.everyMinutes * MINUTE;
    return new Date(Math.floor(now.getTime() / length) * length);
  }
  const [hour, minute] = job.at.split(":").map(Number);
  const offset = (hour * 60 + minute) * MINUTE;
  return new Date(Math.floor((now.getTime() - offset) / DAY) * DAY + offset);
}
