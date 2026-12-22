/** Either every so many minutes, or once a day at a time in UTC. */
export type Job = { path: string } & ({ everyMinutes: number } | { at: string });

/**
 * The app runs these itself. GitHub's schedules skipped most turns: an hourly
 * one ran about three times a day, which is no use to an evening reminder.
 */
export const JOBS: Job[] = [
  { path: "/api/cron/checkin", everyMinutes: 5 },
  { path: "/api/cron/sync-feeds", everyMinutes: 120 },
  { path: "/api/cron/trending", everyMinutes: 60 },
  { path: "/api/embeddings/cron-backfill", everyMinutes: 360 },
  // Mid-afternoon in Singapore, after the US market's day has closed at the brokers.
  { path: "/api/cron/money", at: "06:40" },
  // 22:50 in Singapore.
  { path: "/api/cron/snapshot", at: "14:50" },
];

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** When the job's latest turn began. */
export function turnOf(job: Job, now: Date): Date {
  if ("everyMinutes" in job) {
    const length = job.everyMinutes * MINUTE;
    return new Date(Math.floor(now.getTime() / length) * length);
  }
  const [hour, minute] = job.at.split(":").map(Number);
  const offset = (hour * 60 + minute) * MINUTE;
  return new Date(Math.floor((now.getTime() - offset) / DAY) * DAY + offset);
}
