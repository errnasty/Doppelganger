import { duration } from "@/modules/home/format";
import { isKind } from "./activities";

/**
 * What the messages to phones say. Plain rules: nothing here goes to an AI, and
 * money is never mentioned, because a locked screen can be read by anyone.
 */
export type Message = { title: string; body: string; url: string };

const sentence = (parts: (string | null | false | undefined)[]) => parts.filter(Boolean).join(" ");
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// Vitals calls 65 and over "Balanced" or better, and under 50 "Strained".
function readinessTitle(value: number) {
  if (value >= 65) return `Ready to train: ${value}`;
  return value >= 50 ? `Take it steady today: ${value}` : `An easy day today: ${value}`;
}

export type Morning = {
  readiness: number | null;
  planned: { name: string; size: string | null } | null;
  cards: { due: number; minutes: number };
};

/** Null when there is nothing worth waking a phone for. */
export function morningMessage({ readiness, planned, cards }: Morning): Message | null {
  if (readiness === null && !planned && !cards.due) return null;
  const body = sentence([
    planned && `${planned.name}${planned.size ? `, ${planned.size}` : ""} is on your plan.`,
    cards.due > 0 && `${plural(cards.due, "card")} due, about ${plural(Math.max(1, cards.minutes), "minute")}.`,
  ]);
  return {
    title: readiness === null ? "Good morning" : readinessTitle(readiness),
    body: body || "Nothing else is due today.",
    url: "/home",
  };
}

export type Done = { id: string; date: string; name: string; type: string; seconds: number; distance: string | null; duration: string };
export type SkillNow = { name: string; level: number; left: number; levelBefore: number };

const kilometres = (a: Done) => (a.distance ? Number.parseFloat(a.distance) : 0);
/** Garmin has several type keys for one sport; the first word it shares is enough here. */
const sameSport = (a: string, b: string) => a === b || ["running", "cycling", "swimming", "strength", "hiking", "rowing"].some((k) => isKind(k, a) && isKind(k, b));
/** Fewer of the same sport than this, and "longest" says nothing. */
const LEAST_BEFORE = 3;

/** `recent` is everything else in the last 30 days; `skills` those this activity counts toward. */
export function activityMessage(done: Done, recent: Done[], skills: SkillNow[]): Message {
  const size = kilometres(done) > 0 ? `${done.distance} in ${done.duration}` : done.duration;
  const before = recent.filter((a) => a.id !== done.id && sameSport(a.type, done.type));
  const far = kilometres(done) > 0 && before.every((a) => kilometres(a) > 0);
  const measure = far ? kilometres : (a: Done) => a.seconds;
  const longest = before.length >= LEAST_BEFORE && before.every((a) => measure(a) < measure(done));
  const up = skills.find((s) => s.level > s.levelBefore);
  const next = skills.filter((s) => s.left > 0).sort((a, b) => a.left - b.left)[0];
  return {
    title: up ? `${up.name} is now level ${up.level}` : `${done.name}: ${size}`,
    body:
      sentence([
        up && `${done.name}: ${size}.`,
        longest && "Your longest in the last 30 days.",
        !up && next && `${duration(next.left)} more to ${next.name} level ${next.level + 1}.`,
      ]) || "It’s in your activities. Tap to see how it went.",
    url: `/body/activities/${encodeURIComponent(done.id)}`,
  };
}

type Stat = { label: string; now: number | null; before: number | null };
export type WeekSkill = { name: string; minutes: number; left: number; level: number; idleDays: number | null };

/** The most a week's suggestion asks for. */
const WITHIN_REACH = 5 * 60;

/** One thing to try, or null for someone without skills or with nothing in reach. */
export function nextWeek(skills: WeekSkill[]): string | null {
  const idle = skills.filter((s) => s.minutes === 0 && s.idleDays !== null && s.idleDays >= 7 && s.idleDays <= 60).sort((a, b) => a.idleDays! - b.idleDays!)[0];
  if (idle) return `Try an hour of ${idle.name}. You last practised it ${plural(idle.idleDays!, "day")} ago.`;
  const near = skills.filter((s) => s.minutes > 0 && s.left > 0 && s.left <= WITHIN_REACH).sort((a, b) => a.left - b.left)[0];
  return near ? `${duration(near.left)} more of ${near.name} takes you to level ${near.level + 1}.` : null;
}

export type Week = {
  minutes: number;
  before: number;
  stats: Stat[];
  /** Activities this week and the week before. Null when Body couldn't be asked. */
  activities: [number, number] | null;
  levels: { name: string; level: number }[];
  next: string | null;
};

export function weekMessage({ minutes, before, stats, activities, levels, next }: Week): Message | null {
  const moved = stats
    .flatMap((s) => (s.now === null || s.before === null || s.now === s.before ? [] : [{ label: s.label, by: s.now - s.before }]))
    .sort((a, b) => Math.abs(b.by) - Math.abs(a.by))[0];
  if (!minutes && !moved && !levels.length && !activities?.[0]) return null;
  const change = minutes - before;
  const trained = activities && (activities[0] || activities[1]) ? `${plural(activities[0], "activity", "activities")}, against ${activities[1]} the week before` : null;
  // Knowledge has nothing to do with how often someone trained.
  const why = moved && moved.label !== "Knowledge" ? trained : null;
  return {
    title: minutes ? `Your week: ${duration(minutes)} of practice` : "Your week is ready",
    body: sentence([
      minutes > 0 && before > 0 && change !== 0 && `${duration(Math.abs(change))} ${change > 0 ? "more" : "less"} than last week.`,
      moved && `${moved.label} ${moved.by > 0 ? "up" : "down"} ${Math.abs(moved.by)}${why ? `: ${why}` : ""}.`,
      levels[0] && `${levels[0].name} reached level ${levels[0].level}.`,
      next,
    ]) || "Tap to see how it went.",
    url: "/home/week",
  };
}
