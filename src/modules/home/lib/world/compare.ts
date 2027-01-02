import type { World } from "@/lib/vitals/types";
import { ahead, along, below, within, zAt, zOfTop } from "./normal";
import { ACTIVE_MINUTES, BOOKS_A_YEAR, LIFT_AGES, LIFTED, LIFTED_AT, type LiftKey, READING_MINUTES, READS_DAYS, RESTING_HR, type Sex, TRAINS_TWICE, VO2MAX, VO2MAX_AT } from "./norms";
import { remembered, trainingLoad, weeklyVolume } from "./own-scales";
import { pointsAt } from "./points";
import { nextAfter, type Rank, rankOf } from "./ranks";

export type Person = { age: number; sex: Sex };
/** How far above the middle a figure is, among people like them. */
type Curve = (value: number) => number;

/** How fast someone who runs this far in this time uses oxygen (Daniels and Gilbert, 1979). */
export function vo2maxOf(metres: number, seconds: number): number {
  const minutes = seconds / 60;
  const speed = metres / minutes;
  const used = -4.6 + 0.182258 * speed + 0.000104 * speed * speed;
  return used / (0.8 + 0.1894393 * Math.exp(-0.012778 * minutes) + 0.2989558 * Math.exp(-0.1932605 * minutes));
}

const vo2max = ({ age, sex }: Person): Curve => {
  const row = VO2MAX[sex][Math.max(0, Math.min(5, Math.floor(age / 10) - 2))];
  const points = row.map((value, i) => [value, zAt(VO2MAX_AT[i])] as const);
  return (value) => along(points, value);
};
const fiveKm = (person: Person): Curve => {
  const compare = vo2max(person);
  return (seconds) => compare(vo2maxOf(5000, seconds));
};
const restingHr = ({ sex }: Person): Curve => {
  const [low, high] = RESTING_HR[sex];
  return (bpm) => ((low + high) / 2 - bpm) / ((high - low) / 2 / 1.96);
};
/** Few people do a lot and many do a little, so it's the logarithm that follows the curve. */
const activeMinutes: Curve = (minutes) => {
  const { quarter, half, threeQuarters } = ACTIVE_MINUTES;
  const points = [[Math.log(quarter), -0.6745], [Math.log(half), 0], [Math.log(threeQuarters), 0.6745]] as const;
  return minutes <= 0 ? -Infinity : along(points, Math.log(minutes));
};
/**
 * There is no study of what everyone can lift, only of people who compete. So
 * everyone who trains is taken to be as strong as they are, which is harsh, and
 * whoever doesn't train to be weaker than nine in ten of them.
 */
const lifted = ({ age, sex }: Person, lift: LiftKey): Curve => {
  const row = LIFTED[sex][lift][LIFT_AGES.findIndex((to) => age <= to)];
  const [trains, weakest] = [TRAINS_TWICE[sex], row[1]];
  const points = row.map((value, i) => [value, zAt(LIFTED_AT[i])] as const);
  return (ratio) =>
    zOfTop(ratio >= weakest ? trains * (1 - below(along(points, ratio))) : 1 - (1 - trains * 0.9) * Math.max(0, ratio / weakest));
};
/**
 * No study and no competition says what people press overhead, row or pull up,
 * so these are compared as the bench press that usually goes with them. The
 * ratios are this app's own.
 */
const OF_A_BENCH = { press: 0.63, pull: 1 } as const;
export type OtherLift = keyof typeof OF_A_BENCH;
/** Studies stop at "twice a week or more", so more than that counts the same. */
const gymDays = ({ sex }: Person): Curve => (days) => zOfTop(1 - (1 - TRAINS_TWICE[sex]) * Math.min(1, days / 2));
const readingDays: Curve = (days) => zOfTop(along(READS_DAYS, Math.min(7, days)));
/** Among those who read that day: the average is above the middle because a few read for hours. */
const readingMinutes: Curve = (minutes) => {
  const { half, average } = READING_MINUTES;
  return minutes <= 0 ? -Infinity : Math.log(minutes / half) / Math.sqrt(2 * Math.log(average / half));
};

/** Past fifty a year the survey doesn't tell people apart. */
const booksAYear: Curve = (books) => {
  const points = BOOKS_A_YEAR.map(([value, share]) => [value, zOfTop(share)] as const);
  return books <= 0 ? -Infinity : along(points, Math.min(50, books));
};

export type MeasureId = "vo2max" | "five_km" | "resting_hr" | "active_minutes" | "longest_run" | LiftKey | OtherLift | "gym_days" | "pull_ups" | "weekly_volume" | "training_load" | "days" | "minutes" | "cards" | "remembered" | "books";
export type Measure = {
  id: MeasureId;
  value: number;
  /** The share of adults at or ahead. Null when no study says. */
  share: number | null;
  /** Compared through another lift or on a scale of this app's own, for want of a study. */
  estimated?: boolean;
  /** What it is worth on its own. */
  points?: number;
  /** How much of the part's points it decides, from 0 to 1. 0 when counting it would lower them and it may not. */
  counts?: number;
};
export type PartId = "stamina" | "strength" | "mind";
export type Part = {
  id: PartId;
  measures: Measure[];
  share: number | null;
  /** 0 to 100, from the same comparison as the rank. */
  points: number | null;
  rank: Rank | null;
  /** The one figure that would do it, with the others as they are. */
  next: { rank: Rank; id: MeasureId; value: number } | null;
};

type Compared = { id: MeasureId; value: number | null | undefined; weight: number; curve: Curve; aim: { step: number; furthest: number }; estimated?: boolean; /** Left out when counting it would lower the whole. */ raises?: boolean };

type Known = Compared & { value: number };
/**
 * The figures that count, and what they come to together. Those that may only
 * raise it are taken from the best down, for as long as each still does.
 */
function weigh(known: Known[], instead?: { id: MeasureId; value: number }) {
  const all = known.map((k) => ({ ...k, z: within(k.curve(instead?.id === k.id ? instead.value : k.value)) }));
  const counted = all.filter((k) => !k.raises);
  const mean = () => counted.reduce((sum, k) => sum + k.weight * k.z, 0) / counted.reduce((sum, k) => sum + k.weight, 0);
  for (const k of all.filter((x) => x.raises).sort((a, b) => b.z - a.z)) if (k.z > mean()) counted.push(k);
  return { z: mean(), counted };
}

/** Adds up a part's figures, each by how much it says. */
function part(id: PartId, compared: Compared[], shown: Measure[] = [], enough: (ids: MeasureId[]) => boolean = () => true): Part {
  const known = compared.flatMap((c) => (c.value == null ? [] : [{ ...c, value: c.value }]));
  const ready = known.some((k) => !k.raises) && enough(known.map((k) => k.id));
  const { z, counted } = ready ? weigh(known) : { z: 0, counted: [] };
  const total = counted.reduce((sum, k) => sum + k.weight, 0);
  const measures = [
    ...known.map((c) => {
      const own = c.curve(c.value);
      const counts = counted.some((k) => k.id === c.id) ? c.weight / total : 0;
      return { id: c.id, value: c.value, share: ahead(own), points: pointsAt(own), counts, estimated: c.estimated };
    }),
    ...shown,
  ];
  if (!ready) return { id, measures, share: null, points: null, rank: null, next: null };
  const share = ahead(z);
  const rank = rankOf(share);
  const goal = nextAfter(rank);
  const next = goal && nearest(known, (instead) => rankOf(ahead(weigh(known, instead).z)), goal.rank);
  return { id, measures, share, points: pointsAt(z), rank, next: next && goal && { rank: goal.rank, ...next } };
}

const reached = (now: Rank, goal: Rank) => now.tier > goal.tier || (now.tier === goal.tier && now.step >= goal.step);

/** The first figure, from the one that counts most, that could reach `goal` without the impossible. */
function nearest(known: Known[], rankWith: (instead: { id: MeasureId; value: number }) => Rank, goal: Rank) {
  for (const { id, value, aim } of known.toSorted((a, b) => b.weight - a.weight)) {
    const up = aim.furthest > value ? 1 : -1;
    const start = up * Math.floor((up * value) / aim.step) * aim.step;
    for (let n = 1; n <= 400; n++) {
      const tried = start + up * n * aim.step;
      if (up * tried > up * aim.furthest) break;
      if (reached(rankWith({ id, value: tried }), goal)) return { id, value: Math.round(tried * 100) / 100 };
    }
  }
  return null;
}

/** What reading and studying looked like over the last weeks. */
export type Study = {
  days: number;
  minutes: number | null;
  /** The share of the flashcards that isn't overdue. */
  cards: number | null;
  remembered: number | null;
  /** Finished in the last twelve months. */
  books: number | null;
};

const only = (id: MeasureId, value: number | null | undefined): Measure[] => (value == null ? [] : [{ id, value, share: null }]);

export function compare(person: Person, body: World | null, study: Study | null): { parts: Part[]; share: number | null; rank: Rank | null } {
  const stamina = part(
    "stamina",
    [
      { id: "vo2max", value: body?.vo2max, weight: 45, curve: vo2max(person), aim: { step: 0.5, furthest: 75 } },
      { id: "five_km", value: body?.five_km?.seconds, weight: 20, curve: fiveKm(person), aim: { step: 5, furthest: 780 } },
      { id: "resting_hr", value: body?.resting_hr, weight: 15, curve: restingHr(person), aim: { step: 1, furthest: 38 } },
      { id: "active_minutes", value: body?.active_minutes, weight: 10, curve: activeMinutes, aim: { step: 10, furthest: 1000 } },
      { id: "training_load", value: body?.training_load, weight: 10, curve: trainingLoad, aim: { step: 5, furthest: 80 }, estimated: true, raises: true },
    ],
    only("longest_run", body?.longest_run_m),
    (ids) => ids.includes("vo2max") || ids.includes("five_km"),
  );
  const lift = (id: LiftKey): Compared => ({
    id,
    value: body?.lifts.find((l) => l.key === id)?.ratio,
    weight: 20,
    curve: lifted(person, id),
    aim: { step: 0.05, furthest: 5 },
  });
  const other = (id: OtherLift): Compared => ({
    id,
    value: body?.other_lifts.find((l) => l.key === id)?.ratio,
    weight: 7.5,
    curve: (ratio) => lifted(person, "bench")(ratio / OF_A_BENCH[id]),
    aim: { step: 0.05, furthest: 3 },
    estimated: true,
  });
  const strength = part(
    "strength",
    [
      lift("squat"),
      lift("bench"),
      lift("deadlift"),
      other("press"),
      other("pull"),
      { id: "weekly_volume", value: body?.weekly_volume, weight: 15, curve: weeklyVolume, aim: { step: 5, furthest: 135 }, estimated: true, raises: true },
      { id: "gym_days", value: body?.gym_days, weight: 10, curve: gymDays(person), aim: { step: 0.5, furthest: 2 } },
    ],
    only("pull_ups", body?.pull_ups?.reps),
    (ids) => ids.some((id) => id !== "gym_days" && id !== "weekly_volume"),
  );
  const mind = part(
    "mind",
    [
      { id: "days", value: study?.days, weight: 40, curve: readingDays, aim: { step: 0.5, furthest: 7 } },
      { id: "minutes", value: study?.minutes, weight: 25, curve: readingMinutes, aim: { step: 5, furthest: 240 } },
      { id: "remembered", value: study?.remembered, weight: 20, curve: remembered, aim: { step: 10, furthest: 460 }, estimated: true, raises: true },
      { id: "books", value: study?.books, weight: 15, curve: booksAYear, aim: { step: 1, furthest: 50 }, raises: true },
    ],
    only("cards", study?.cards),
    (ids) => ids.includes("minutes"),
  );
  const parts = [stamina, strength, mind];
  const placed = parts.flatMap((p) => (p.share === null ? [] : [p.share]));
  // One part alone says nothing about a person as a whole.
  if (placed.length < 2) return { parts, share: null, rank: null };
  const share = ahead(placed.reduce((sum, s) => sum + zOfTop(s), 0) / placed.length);
  return { parts, share, rank: rankOf(share) };
}
