import { z } from "zod";
import { addDays, dayLabel, isDay } from "@/lib/days";
import type { Exercise as Known, Planning } from "@/lib/vitals/types";
import { equipmentOf, needsNothing } from "./equipment";
import { matchExercise } from "./match";
import { withinLimits } from "./limits";
import type { Change, Exercise, Session } from "./schema";

/**
 * What the app holds the AI to. It names exercises and says how many; which of
 * them exist, how heavy they may be, how long it all takes and which days are
 * Garmin's are worked out here.
 */
export const replySchema = z.object({
  answer: z.string().min(1).max(1200),
  /** Only when they said how long they have. */
  limit_minutes: z.number().nullish(),
  days: z
    .array(
      z.object({
        day: z.string(),
        kind: z.enum(["gym", "home", "run", "rest"]),
        title: z.string().nullish(),
        /** For a run. The app works out the rest. */
        minutes: z.number().nullish(),
        exercises: z
          .array(z.object({ name: z.string(), sets: z.number(), reps: z.number().nullish(), seconds: z.number().nullish(), weight_kg: z.number().nullish() }))
          .nullish(),
      }),
    )
    .max(20),
  outline: z.array(z.object({ week: z.string(), focus: z.string() })).max(40).nullish(),
});
export type Reply = z.infer<typeof replySchema>;

/** This week and the next, from its Monday. */
export const PLAN_DAYS = 14;
export const weekdayOf = (day: string) => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
export const mondayOf = (day: string) => addDays(day, -weekdayOf(day));

const HEAVY = new Set(["SQUAT", "DEADLIFT", "BENCH_PRESS", "SHOULDER_PRESS", "ROW", "PULL_UP"]);
const FEW_REPS = 8;
/** Seconds between sets: long after a heavy one, short after one without a weight. */
const restAfter = (category: string, reps: number | null, weight: number | null) =>
  !weight ? 45 : HEAVY.has(category) && (reps ?? 0) <= FEW_REPS ? 120 : 75;

const REP_S = 3.5;
const CHANGE_S = 60;
const WARM_UP_S = { gym: 300, home: 180, run: 0 };

/** How long a session takes, from its sets and the rests between them. */
export function minutesOf(kind: Session["kind"], exercises: Exercise[]): number {
  const work = exercises.reduce((sum, e) => sum + e.sets * ((e.seconds ?? (e.reps ?? 0) * REP_S) + e.rest_s) - e.rest_s + CHANGE_S, 0);
  return Math.max(5, Math.round((WARM_UP_S[kind] + work) / 60));
}

const FEWEST_SETS = 2;
/** Takes sets off the end until it fits, and then whole exercises. The first ones matter most. */
export function fit(kind: Session["kind"], exercises: Exercise[], limit: number): Exercise[] {
  let left = exercises;
  while (left.length > 1 && minutesOf(kind, left) > limit) {
    const most = Math.max(...left.map((e) => e.sets));
    const at = most > FEWEST_SETS ? left.findLastIndex((e) => e.sets === most) : -1;
    left = at < 0 ? left.slice(0, -1) : left.map((e, i) => (i === at ? { ...e, sets: e.sets - 1 } : e));
  }
  return left;
}

/** Rounded down to what a bar or a rack has: 2.5 kg apart, or half a kilo for the light ones. */
export const loadable = (kg: number) => {
  const apart = kg >= 20 ? 2.5 : 0.5;
  return Math.max(0.5, Math.floor(kg / apart) * apart);
};
/** The most it goes up at once: a plate a side, a twentieth, or for a light one an eighth. */
const stepUp = (kg: number) => Math.max(kg * 1.05, kg + Math.min(2.5, kg / 8));
/** Strength grows as fast with a few reps left as at failure, and tires them less (Robinson et al., 2024). */
const REPS_LEFT = 2;
/** Epley, the other way around. */
const heaviestFor = (oneRepMax: number, reps: number) => oneRepMax / (1 + (reps + REPS_LEFT) / 30);

/**
 * What they lifted last is the only thing a weight can go by, so one never
 * written down stays open. For as many reps as last time it goes up a step. For
 * another number of reps it follows their best lift, with some left.
 */
export function safeWeight(wanted: number | null | undefined, reps: number | null, known: Pick<Known, "last_reps" | "last_weight_kg">, oneRepMax?: number): number | null {
  const last = known.last_weight_kg;
  if (!last || !wanted || wanted <= 0) return null;
  const [now, before] = [reps ?? 0, known.last_reps ?? 0];
  const able = oneRepMax && reps ? heaviestFor(oneRepMax, reps) : null;
  const most = now > before ? Math.min(last, able ?? last) : now < before ? Math.max(stepUp(last), able ?? 0) : stepUp(last);
  // Whatever they lifted last time, they have the plates for.
  return wanted === last && most >= last ? last : loadable(Math.min(wanted, most));
}

const between = (n: number, low: number, high: number) => Math.min(high, Math.max(low, Math.round(n)));

function exerciseFrom(raw: NonNullable<Reply["days"][number]["exercises"]>[number], known: Known[], maxes: Record<string, number>): Exercise | null {
  const it = matchExercise(known, raw.name);
  if (!it || !(raw.reps || raw.seconds)) return null;
  const held = Boolean(raw.seconds) && (!raw.reps || it.category === "PLANK");
  const reps = held ? null : between(raw.reps ?? 10, 1, 50);
  const weight = held ? null : safeWeight(raw.weight_kg, reps, it, maxes[it.exercise]);
  return {
    category: it.category,
    exercise: it.exercise,
    label: it.label,
    part: it.part ?? null,
    sets: between(raw.sets, 1, 8),
    reps,
    seconds: held ? between(raw.seconds!, 5, 600) : null,
    weight_kg: weight,
    rest_s: restAfter(it.category, reps, weight),
  };
}

export type Around = {
  today: string;
  known: Known[];
  garmin: Planning["garmin"];
  /** What the plan has now, by day. */
  now: Map<string, Session>;
  /** The longest they want to train, unless this time they said otherwise. */
  longest: number;
  load: Planning["load"];
  readiness: Planning["readiness"];
  /** What they have at home, in their words. */
  equipment: string;
  /** The weekdays they train on, when only those will do. Null when they asked for a day themselves. */
  days: number[] | null;
  /** What they train for, on its day. */
  events: { day: string; name: string }[];
};

/** A session as one line, whatever order the database gave its parts back in. */
export const print = (s: Session | null | undefined): string =>
  s ? JSON.stringify([s.kind, s.title, s.minutes, s.exercises.map((e) => [e.exercise, e.sets, e.reps, e.seconds, e.weight_kg, e.rest_s])]) : "";

/** The days that would really change, each as the app can stand behind it, and what it held back. */
export function changesFrom(reply: Reply, around: Around): { changes: Change[]; limits: string[] } {
  const { today, known, garmin, now, longest, load } = around;
  const bare = equipmentOf(around.equipment) === "none";
  const limits = new Set<string>();
  const held = (day: string, session: Session) => {
    const { session: safe, limit } = withinLimits(day, session, around);
    if (limit) limits.add(limit);
    found.set(day, safe);
  };
  const end = addDays(mondayOf(today), PLAN_DAYS - 1);
  const limit = reply.limit_minutes ? between(reply.limit_minutes, 10, 240) : longest;
  const runs = new Set(garmin.filter((g) => !g.rest && /run/.test(g.type ?? "")).map((g) => g.date));
  const found = new Map<string, Session | null>();
  for (const d of reply.days) {
    if (!isDay(d.day) || d.day < today || d.day > end) continue;
    if (d.kind === "rest") {
      found.set(d.day, null);
      continue;
    }
    if (around.days && !around.days.includes(weekdayOf(d.day))) {
      limits.add(`Nothing on ${dayLabel(d.day)}, which isn’t one of your training days.`);
      continue;
    }
    const title = d.title?.trim().slice(0, 60);
    if (d.kind === "run") {
      // Garmin's runs stay as they are, and one a day is enough.
      if (runs.has(d.day)) continue;
      held(d.day, { kind: "run", title: title || "Easy run", minutes: between(Math.min(d.minutes ?? 30, limit), 10, 180), exercises: [] });
      continue;
    }
    const named = (d.exercises ?? []).flatMap((e) => exerciseFrom(e, known, load.one_rep_max) ?? []).filter((e, i, all) => all.findIndex((x) => x.exercise === e.exercise) === i);
    const exercises = d.kind === "home" && bare ? named.filter(needsNothing) : named;
    const without = named.filter((e) => !exercises.includes(e)).map((e) => e.label);
    if (without.length) limits.add(`Left out ${without.join(", ")}: your goals say you have no equipment at home.`);
    if (!exercises.length) continue;
    const kept = fit(d.kind, exercises.slice(0, 12), limit);
    held(d.day, { kind: d.kind, title: title || (d.kind === "home" ? "Home workout" : "Gym session"), minutes: minutesOf(d.kind, kept), exercises: kept });
  }
  const changes = [...found]
    .map(([day, session]) => ({ day, session }))
    .filter((c) => print(now.get(c.day)) !== print(c.session))
    .sort((a, b) => a.day.localeCompare(b.day));
  return { changes, limits: [...limits] };
}

// ── the two weeks as they are shown ─────────────────────────────────────────────

/** `watch`: whether a copy is on their watch, and still says the same. */
export type Own = Session & { day: string; watch: "sent" | "old" | null };
export type Status = "done" | "missed" | null;
export type Item =
  | { own: true; day: string; session: Own; status: Status; href: string | null }
  | { own: false; day: string; planned: Planning["garmin"][number]; status: Status; href: string | null };
export type PlanDay = { day: string; items: Item[] };

type Done = Planning["done"][number];
const link = (d: Done | undefined) => (d?.workout_id ? `/body/gym/${d.workout_id}` : d?.activity_id ? `/body/activities/${d.activity_id}` : null);

/** Whether something done that day was this session. Anything but a run will do for one at home. */
const fulfils = (d: Done, s: Session) => (s.kind === "run" ? d.kind === "run" : s.kind === "gym" ? d.kind === "gym" : d.kind !== "run");

/** `sent` are the workouts the plan put on their watch, which Garmin's calendar tells of as well. */
export function layOut({ today, garmin, done, sessions, sent }: { today: string; garmin: Planning["garmin"]; done: Done[]; sessions: Own[]; sent: string[] }): PlanDay[] {
  const ours = new Set(sent);
  const start = mondayOf(today);
  return Array.from({ length: PLAN_DAYS }, (_, i) => addDays(start, i)).map((day) => {
    const status = (isDone: boolean): Status => (isDone ? "done" : day < today ? "missed" : null);
    const theirs = garmin.filter((g) => g.date === day && !g.rest);
    const items: Item[] = theirs
      .filter((g) => !g.workout_id || !ours.has(g.workout_id))
      .map((planned) => ({ own: false, day, planned, status: status(Boolean(planned.activity_id)), href: planned.activity_id ? `/body/activities/${planned.activity_id}` : null }));
    const taken = new Set(theirs.filter((g) => !g.workout_id || !ours.has(g.workout_id)).map((g) => g.activity_id));
    const session = sessions.find((s) => s.day === day);
    if (session) {
      const did = done.find((d) => d.date === day && fulfils(d, session) && !(d.activity_id && taken.has(d.activity_id)));
      items.push({ own: true, day, session, status: status(Boolean(did)), href: link(did) });
    }
    return { day, items };
  });
}

/** Where the plan opens: today if there's anything left to do, else the next day that has something. */
export function openOn(days: PlanDay[], today: string): string {
  const next = days.find((d) => d.day >= today && d.items.some((i) => i.status === null));
  return next?.day ?? today;
}
