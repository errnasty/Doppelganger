import { dayIn } from "@/lib/days";

// The schedule can run late, so a reminder may still go out this long after its
// time. Later than that it would be a nuisance.
const LATEST = 180;

export function minutesInto(timezone: string, now: Date): number {
  const [h, m] = now
    .toLocaleTimeString("en-GB", { timeZone: timezone, hour: "2-digit", minute: "2-digit" })
    .split(":")
    .map(Number);
  return h * 60 + m;
}

/** How long after `at` it is where they are, in minutes. Null before it, or too late to bother. */
export function lateBy(timezone: string, at: number, now: Date): number | null {
  const late = minutesInto(timezone, now) - at;
  return late >= 0 && late <= LATEST ? late : null;
}

/** The day to remind about, or null when it isn't time or was already done. */
export function dueReminder(
  person: { timezone: string; reminderMinutes: number; lastRemindedOn: string | null },
  now: Date,
): string | null {
  const day = dayIn(person.timezone, now);
  return lateBy(person.timezone, person.reminderMinutes, now) !== null && person.lastRemindedOn !== day ? day : null;
}

const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /\.push\.apple\.com$/,
  /\.push\.services\.mozilla\.com$/,
  /\.notify\.windows\.com$/,
];

/** The server posts to this address, so only browsers' own push services count. */
export function isPushEndpoint(raw: string): boolean {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && !url.port && PUSH_HOSTS.some((h) => h.test(url.hostname));
  } catch {
    return false;
  }
}
