import { duration } from "@/modules/home/format";

/** What a suggestion is chosen from. Null means it isn't known today. */
export type Facts = {
  /** Today's readiness, 0–100, when there is enough behind it. */
  readiness: number | null;
  daysSinceGym: number | null;
  /** What the training plan still asks for today. */
  planned: { name: string; size: string | null } | null;
  /** A change to that plan waits for an answer. */
  waiting: boolean;
  cards: { due: number; minutes: number };
  toSort: number;
  /** Without feeds there is no brief to open. */
  hasFeeds: boolean;
  skills: { id: string; name: string; level: number; left: number; idleDays: number | null }[];
};
export type Suggestion = { id: string; text: string; action: string; href: string };

// Vitals calls 65 and over "Balanced" or better, and under 50 "Strained".
const READY = 65;
const STRAINED = 50;
/** Rest days are part of training; after two months "since the gym" says nothing. */
const GYM_GAP = [3, 60];
const NEARLY_THERE_MINUTES = 120;
const IDLE_GAP = [7, 60];

const within = (n: number | null, [from, to]: number[]) => n !== null && n >= from && n <= to;

/**
 * Things worth doing now, from all four tabs, the most useful first. Plain
 * rules, so nothing here is sent to an AI. There is always at least one.
 */
export function suggest({ readiness, daysSinceGym, planned, waiting, cards, toSort, hasFeeds, skills }: Facts): Suggestion[] {
  const all: Suggestion[] = [];
  const strained = readiness !== null && readiness < STRAINED;
  if (strained) {
    all.push({ id: "rest", text: "Your body needs an easy day.", action: "See why", href: "/body" });
  } else if (planned) {
    all.push({
      id: "plan",
      text: `Your plan has ${planned.name} today${planned.size ? `, ${planned.size}` : ""}.`,
      action: "See the plan",
      href: "/body/plan",
    });
  } else if (within(daysSinceGym, GYM_GAP)) {
    const gap = `been ${daysSinceGym} days since the gym.`;
    const text = readiness !== null && readiness >= READY ? `You’re ready to train, and it’s ${gap}` : `It’s ${gap}`;
    all.push({ id: "gym", text, action: "Log a session", href: "/body/gym" });
  }
  if (waiting) all.push({ id: "change", text: "Your training plan has a suggested change.", action: "See the change", href: "/body/plan" });
  if (cards.due > 0) {
    const one = cards.due === 1;
    all.push({
      id: "cards",
      text: `${cards.due} ${one ? "card is" : "cards are"} due. ${one ? "It takes" : "They take"} about ${cards.minutes === 1 ? "a minute" : `${cards.minutes} minutes`}.`,
      action: one ? "Review it" : "Review cards",
      href: "/study?tab=review",
    });
  }
  if (toSort > 0) {
    all.push({
      id: "sort",
      text: `${toSort} ${toSort === 1 ? "payment needs" : "payments need"} sorting.`,
      action: toSort === 1 ? "Sort it" : "Sort them",
      href: "/money/transactions?review=1",
    });
  }
  const near = skills
    .filter((s) => s.left > 0 && s.left <= NEARLY_THERE_MINUTES && s.idleDays !== null)
    .sort((a, b) => a.left - b.left)[0];
  if (near) {
    all.push({
      id: "level",
      text: `${duration(near.left)} more of ${near.name} takes you to level ${near.level + 1}.`,
      action: `Open ${near.name}`,
      href: `/home/skills/${near.id}`,
    });
  }
  const idle = skills
    .filter((s) => s !== near && within(s.idleDays, IDLE_GAP))
    .sort((a, b) => b.idleDays! - a.idleDays!)[0];
  if (idle) {
    all.push({
      id: "idle",
      text: `It’s been ${idle.idleDays} days since you practised ${idle.name}.`,
      action: `Open ${idle.name}`,
      href: `/home/skills/${idle.id}`,
    });
  }
  if (!hasFeeds) {
    all.push({
      id: "feeds",
      text: "Follow a few sites you like, and Mind writes you a brief from them each day.",
      action: "Find feeds",
      href: "/feeds",
    });
    return all;
  }
  all.push({
    id: "brief",
    text: all.length ? "Catch up on today’s brief." : "Nothing is due. Catch up on today’s brief.",
    action: "Open the brief",
    href: "/today",
  });
  return all;
}
