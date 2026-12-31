import { daysBetween } from "@/lib/days";
import { count } from "@/lib/ui/count";

/** All the owner is told about one person. Nothing they keep, ask, measure or spend belongs here. */
export type About = {
  /** Has signed in at least once. */
  joined: boolean;
  invitedOn: string | null;
  setUp: { on: boolean; done: number; total: number } | null;
  /** How many connections work and how many stopped. Which ones isn't said. */
  connections: { working: number; stopped: number } | null;
  errors: { week: number; month: number };
  /** Mondays of the weeks they opened the app. */
  weeks: string[];
};

export const SEEN_WEEKS = 8;
/** Below this many besides the owner, a total would tell too much about each. */
export const FEWEST_COUNTED = 3;
const MANY_ERRORS = 5;

const weeksAgo = (monday: string, thisWeek: string) => Math.max(0, Math.round(daysBetween(monday, thisWeek) / 7));
const lastWeek = (weeks: string[]) => weeks.reduce<string | null>((last, w) => (last === null || w > last ? w : last), null);

export function openedWords({ joined, weeks }: About, thisWeek: string): string {
  if (!joined) return "Hasn't signed in yet";
  const last = lastWeek(weeks);
  if (!last) return "No visit counted yet";
  const ago = weeksAgo(last, thisWeek);
  return ago === 0 ? "Opened this week" : ago === 1 ? "Opened last week" : `Opened ${ago} weeks ago`;
}

export type Status = { text: string; tone: "good" | "help" | "none" };

/** What stands out, the thing worth helping with first. */
export function statusOf(about: About, today: string, thisWeek: string): Status {
  const { joined, invitedOn, setUp, connections, errors, weeks } = about;
  if (!joined) {
    if (!invitedOn) return { text: "Invited", tone: "none" };
    const days = Math.max(0, daysBetween(invitedOn, today));
    return { text: days ? `Invited ${count(days, "day")} ago` : "Invited today", tone: "none" };
  }
  const last = lastWeek(weeks);
  const away = last === null ? 0 : weeksAgo(last, thisWeek);
  const settingUp = setUp?.on && setUp.done < setUp.total;
  if (connections?.stopped) return { text: connections.stopped === 1 ? "A connection stopped" : `${connections.stopped} connections stopped`, tone: "help" };
  if (settingUp && away >= 2) return { text: "Stopped during setup", tone: "help" };
  if (errors.week >= MANY_ERRORS) return { text: "Getting errors", tone: "help" };
  if (away >= 3) return { text: "Away for a while", tone: "help" };
  if (!settingUp && last === null) return { text: "No problems", tone: "none" };
  return settingUp ? { text: "Setting up", tone: "none" } : { text: "Working well", tone: "good" };
}

/** "3 of 5": the weeks opened, of those since counting began for them. */
export function weeksActive(weeks: string[], since: string, thisWeek: string): string {
  const over = Math.min(SEEN_WEEKS, weeksAgo(since, thisWeek) + 1);
  const opened = weeks.filter((w) => weeksAgo(w, thisWeek) < over).length;
  return `${opened} of ${over}`;
}

/** Where something failed, for pages and requests that go by their address. */
export const placeWords = (place: string) => place.replace(/^render /, "Screen ").replace(/^route /, "Request ");

/** When something last happened, no closer than the day. */
export function lastSeen(day: string, today: string): string {
  const days = Math.max(0, daysBetween(day, today));
  return days === 0 ? "today" : days < 7 ? "this week" : `${count(Math.floor(days / 7), "week")} ago`;
}

type Visit = { userId: string; week: string; tabs: string[] };

/**
 * How many people used each tab this week. The owner isn't one of them: they
 * know what they did themselves, and could take it off. Null while so few are
 * counted that the totals would be about each of them.
 */
export function tabTotals<T extends string>(visits: Visit[], { ownerId, thisWeek, tabs }: { ownerId: string; thisWeek: string; tabs: readonly T[] }): { of: number; used: { id: T; n: number }[] } | null {
  const counted = visits.filter((v) => v.week === thisWeek && v.tabs.length > 0 && v.userId !== ownerId);
  if (counted.length < FEWEST_COUNTED) return null;
  return { of: counted.length, used: tabs.map((id) => ({ id, n: counted.filter((v) => v.tabs.includes(id)).length })).sort((a, b) => b.n - a.n) };
}
