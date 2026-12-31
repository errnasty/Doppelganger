import type { Tick } from "@/lib/start/state";
import { LESSONS, SAMPLE_LESSONS, type LessonId } from "./lessons";

/** A picture that plays its lesson when it's tapped. */
export type Card = { id: LessonId; label: string; done: boolean };
/** Something of their own to bring in: a screen, or the few taps that put the app on a phone. */
export type Extra = { id: "workout" | "site" | "account" | "install"; label: string; done: boolean; href?: string; on?: "iphone" | "android" };

/** What the guide has to know, read from someone's own data. */
export type Begun = {
  ticks: Tick[];
  skill: boolean;
  checkedIn: boolean;
  /** Null where this server has no Body. */
  workout: boolean | null;
  kept: boolean;
  asked: boolean;
  reviewed: boolean;
  site: boolean;
  account: boolean;
  look: boolean;
  phone: "iphone" | "android" | null;
};

/** Taught by the tour, or done without it. */
function card(b: Begun, id: LessonId): Card {
  const inData: Partial<Record<LessonId, boolean>> = {
    skill: b.skill,
    "check-in": b.checkedIn,
    note: b.kept,
    ask: b.asked,
    look: b.look,
    review: b.reviewed,
  };
  return { id, label: LESSONS[id].label, done: Boolean(inData[id]) || b.ticks.includes(id) };
}

/** The first things to do with your own data. There's nothing to check in with until there's a skill. */
export const ownCards = (b: Begun): Card[] =>
  (["tabs", b.skill ? "check-in" : "skill", "note", "ask", "search", "look"] as const).map((id) => card(b, id));

/** Things worth trying while looking around with sample data. */
export const sampleCards = (b: Begun): Card[] => SAMPLE_LESSONS.filter((id) => id !== "run" || b.workout !== null).map((id) => card(b, id));

export function ownExtras(b: Begun): Extra[] {
  const extras: (Extra | null)[] = [
    b.workout === null ? null : { id: "workout", label: "Add workouts", href: "/body", done: b.workout },
    { id: "site", label: "Follow a site", href: "/feeds?find=1", done: b.site },
    { id: "account", label: "Add an account", href: "/money/accounts/new", done: b.account },
    b.phone && { id: "install", label: "Get the app", on: b.phone, done: b.ticks.includes("install") },
  ];
  return extras.filter((e) => e !== null);
}
