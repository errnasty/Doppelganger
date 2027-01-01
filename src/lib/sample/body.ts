import { addDays, daysBetween } from "@/lib/days";
import { PARTS, type Activity, type ActivityDetail, type BodyDay, type BodySettings, type BodyStats, type BodyYear, type Exercise, type Muscle, type Planning, type Part, type Race, type Stat, type StatDetail, type Trained, type TrainingPlan, type Trend, type Trends, type Workout, type WorkoutDetail, type World } from "@/lib/vitals/types";

/**
 * The body data of a sample account. Real body data lives in Vitals, which must
 * never hold anything made up, so this answers the same questions instead.
 *
 * Every reading is worked out from the date, so the last half year always ends
 * yesterday. Only what the person changes is kept (`SampleBody`), in the sample
 * account itself, and it goes with it.
 */
type Set = { category: string | null; exercise: string | null; reps: number | null; weight_kg: number | null; duration_s: number | null };
type Logged = { id: string; date: string; name: string | null; minutes: number | null; sets: Set[] };
export type SampleBody = {
  /** Added or changed gym sessions, by id. */
  workouts: Logged[];
  removed: string[];
  settings: Partial<BodySettings>;
};
export const NO_CHANGES: SampleBody = { workouts: [], removed: [], settings: {} };

type Ask = { method: string; path: string; body?: unknown };
type Now = { today: string; timezone: string; changes: SampleBody };
/** `changes` only when something is to be kept. Undefined for what a sample can't do. */
type Answer = { data: unknown; changes?: SampleBody };

const HISTORY_DAYS = 182;
const EPOCH = "1970-01-01";
const BODYWEIGHT = 68;
const EXERCISES = [
  { part: "chest", category: "BENCH_PRESS", exercise: "BARBELL_BENCH_PRESS", label: "Bench press", start: 45, gain: 0.7, reps: 6 },
  { part: "legs", category: "SQUAT", exercise: "BARBELL_BACK_SQUAT", label: "Back squat", start: 60, gain: 1.1, reps: 5 },
  { part: "legs", category: "DEADLIFT", exercise: "BARBELL_DEADLIFT", label: "Deadlift", start: 75, gain: 1.25, reps: 5 },
  { part: "back", category: "ROW", exercise: "BARBELL_ROW", label: "Barbell row", start: 40, gain: 0.55, reps: 8 },
  { part: "shoulders", category: "SHOULDER_PRESS", exercise: "OVERHEAD_BARBELL_PRESS", label: "Overhead press", start: 27.5, gain: 0.4, reps: 6 },
] as const;
const byKey = (exercise: string | null) => EXERCISES.find((e) => e.exercise === exercise);
const labelOf = (s: Set) => byKey(s.exercise)?.label ?? (s.exercise ?? s.category ?? "Exercise").replaceAll("_", " ").toLowerCase();

const numberOf = (day: string) => daysBetween(EPOCH, day);
/** Always the same "chance" for a day, from 0 up to 1. */
const chance = (day: string, salt = 0) => {
  const x = Math.sin(numberOf(day) * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();
const clock = (s: number) => {
  const [h, m] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60)];
  const sec = String(Math.round(s % 60)).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
};
const long = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.round((s % 3600) / 60)}m` : `${Math.round(s / 60)}m`);

type Session = { type: string; name: string; km: number | null; pace: number; hr: number; seconds: number };
/** What was done on a day: three runs and two gym sessions most weeks, and a ride now and then. */
function sessionOn(day: string): Session | null {
  if (chance(day) < 0.12) return null;
  const run = (name: string, km: number, pace: number, hr: number): Session => {
    const far = Math.round((km + chance(day, 1) * 1.5) * 100) / 100;
    const per = Math.round(pace + chance(day, 2) * 14);
    return { type: "running", name, km: far, pace: per, hr: Math.round(hr + chance(day, 3) * 6), seconds: Math.round(far * per) };
  };
  switch (weekdayOf(day)) {
    case 1:
      return run("Easy run", 6, 372, 138);
    case 3:
      return run("Tempo run", 8, 318, 158);
    case 6:
      return run("Long run", 13, 356, 147);
    case 2:
    case 5: {
      const minutes = 48 + Math.round(chance(day, 4) * 16);
      return { type: "strength_training", name: weekdayOf(day) === 2 ? "Push day" : "Pull day", km: null, pace: 0, hr: 112, seconds: minutes * 60 };
    }
    case 0:
      return chance(day, 5) < 0.45 ? { type: "cycling", name: "Park connector ride", km: 24.6, pace: 158, hr: 126, seconds: 3890 } : null;
    default:
      return null;
  }
}

/** Hours slept in the night before a day. A day with training behind it brings a longer one. */
const sleptBefore = (day: string) => 6.2 + 1.5 * chance(day, 9) + (sessionOn(addDays(day, -1)) ? 0.5 : 0);

const WORKED: Record<(typeof EXERCISES)[number]["category"], { main: Muscle[]; also: Muscle[] }> = {
  BENCH_PRESS: { main: ["chest"], also: ["triceps", "shoulders"] },
  SQUAT: { main: ["quads", "glutes"], also: ["hamstrings", "adductors", "lower_back"] },
  DEADLIFT: { main: ["glutes", "hamstrings", "lower_back"], also: ["quads", "traps", "lats", "forearms"] },
  ROW: { main: ["lats", "traps"], also: ["biceps", "shoulders", "forearms"] },
  SHOULDER_PRESS: { main: ["shoulders"], also: ["triceps", "traps"] },
};
/** The muscles some sets worked. One that is mainly worked isn't also helping. */
function worked(sets: Set[]) {
  const each = sets.flatMap((s) => WORKED[byKey(s.exercise)?.category ?? ("" as never)] ?? []);
  const main = [...new Set(each.flatMap((w) => w.main))];
  return { main, also: [...new Set(each.flatMap((w) => w.also))].filter((m) => !main.includes(m)) };
}

const LABELS: Record<string, string> = { running: "Running", strength_training: "Strength training", cycling: "Cycling" };
const activityOn = (day: string): Activity | null => {
  const s = sessionOn(day);
  return (
    s && {
      id: String(numberOf(day)),
      date: day,
      name: s.name,
      type: s.type,
      started_at: `${day}T07:10:00Z`,
      seconds: s.seconds,
      duration: long(s.seconds),
      distance: s.km === null ? null : `${s.km.toFixed(1)} km`,
      avg_hr: `${s.hr} bpm`,
    }
  );
};
const days = (today: string, back = HISTORY_DAYS) => Array.from({ length: back }, (_, i) => addDays(today, -1 - i));
const activities = (today: string, back?: number) => days(today, back).flatMap((d) => activityOn(d) ?? []);

const workoutId = (day: string) => `5a3b1e00-0000-4000-8000-${String(numberOf(day)).padStart(12, "0")}`;
const toPlate = (kg: number) => Math.round(kg / 2.5) * 2.5;

/** What was lifted on a gym day. The weights creep up over the half year. */
function lifted(day: string, today: string): Logged | null {
  const s = sessionOn(day);
  if (s?.type !== "strength_training") return null;
  const weeks = (HISTORY_DAYS - daysBetween(day, today)) / 7;
  const sets = (weekdayOf(day) === 2 ? [EXERCISES[0], EXERCISES[1], EXERCISES[4]] : [EXERCISES[2], EXERCISES[3]]).flatMap((e) =>
    [0.9, 1, 1].map((part, i) => ({
      category: e.category,
      exercise: e.exercise,
      reps: e.reps + (i === 0 ? 2 : 0),
      weight_kg: toPlate((e.start + e.gain * weeks) * part),
      duration_s: null,
    })),
  );
  return { id: workoutId(day), date: day, name: s.name, minutes: Math.round(s.seconds / 60), sets };
}

const volume = (sets: Set[]) => sets.reduce((sum, s) => sum + (s.weight_kg ?? 0) * (s.reps ?? 0), 0);

/** Every gym session, newest first, with what was changed by hand laid over it. */
function workouts({ today, changes }: Now): Workout[] {
  const own = new Map(changes.workouts.map((w) => [w.id, w]));
  const watch = days(today).flatMap((d) => lifted(d, today) ?? []);
  const fromWatch = new Set(watch.map((w) => w.id));
  return [...watch.map((w) => own.get(w.id) ?? w), ...changes.workouts.filter((w) => !fromWatch.has(w.id))]
    .filter((w) => !changes.removed.includes(w.id))
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((w) => ({
      ...w,
      name: w.name ?? "Workout",
      started_at: fromWatch.has(w.id) ? `${w.date}T07:10:00Z` : null,
      from_garmin: fromWatch.has(w.id),
      reviewed: true,
      volume_kg: volume(w.sets),
      sets: w.sets.map((s) => ({ ...s, label: labelOf(s), part: byKey(s.exercise)?.part ?? null })),
    }));
}

const heaviest = (sets: Workout["sets"]) => sets.reduce((a, b) => ((b.weight_kg ?? 0) > (a.weight_kg ?? 0) ? b : a));
const oneRep = (s: { weight_kg: number | null; reps: number | null }) =>
  s.weight_kg && s.reps ? Math.round(s.weight_kg * (1 + s.reps / 30) * 10) / 10 : null;

function workoutInFull(w: Workout, all: Workout[]): WorkoutDetail {
  const earlier = all.filter((o) => o.date < w.date);
  return {
    ...w,
    activity_id: w.from_garmin ? String(numberOf(w.date)) : null,
    exercises: [...Map.groupBy(w.sets, (s) => s.label)].map(([label, sets]) => {
      const top = heaviest(sets);
      const best = (s: typeof top) => (s.weight_kg ? `${s.weight_kg} kg × ${s.reps}` : s.reps ? `${s.reps} reps` : null);
      const before = earlier.find((o) => o.sets.some((s) => s.label === label));
      const beforeTop = before && heaviest(before.sets.filter((s) => s.label === label));
      const more = beforeTop ? (top.weight_kg ?? 0) - (beforeTop.weight_kg ?? 0) : 0;
      const ever = Math.max(0, ...earlier.flatMap((o) => o.sets.filter((s) => s.label === label).map((s) => s.weight_kg ?? 0)));
      return {
        label,
        sets,
        volume_kg: volume(sets),
        best: best(top),
        one_rep_max_kg: oneRep(top),
        last: before && beforeTop ? { workout_id: before.id, date: before.date, best: best(beforeTop) ?? "" } : null,
        change: more ? `${more > 0 ? "+" : "−"}${Math.abs(more)} kg` : null,
        improved: more > 0,
        record: ever > 0 && (top.weight_kg ?? 0) > ever,
        ...worked(sets),
      };
    }),
    muscles: { ...worked(w.sets), unknown: w.sets.filter((s) => !byKey(s.exercise)).length },
  };
}

const TRAINED_DAYS = 14;
function trained(now: Now): Trained {
  const sets = workouts(now)
    .filter((w) => daysBetween(w.date, now.today) < TRAINED_DAYS)
    .flatMap((w) => w.sets);
  const count = (part: Part | null) => sets.filter((s) => s.part === part).length;
  return {
    days: TRAINED_DAYS,
    parts: Object.fromEntries(PARTS.map((p) => [p, count(p)])) as Record<Part, number>,
    unknown: count(null),
  };
}

/** The usual runs again, as Garmin's plan. What was run on its day counts as done. */
const plannedRuns = (today: string, from: string, count: number): TrainingPlan["workouts"] =>
  Array.from({ length: count }, (_, i) => addDays(from, i)).flatMap((date) => {
    const s = sessionOn(date);
    if (s?.type !== "running") return [];
    return {
      date,
      name: s.name,
      type: s.type,
      duration: long(Math.round(s.seconds / 300) * 300),
      distance: `${Math.round(s.km!)}.0 km`,
      rest: false,
      race: false,
      activity_id: date < today ? String(numberOf(date)) : null,
      workout_id: `sample-${numberOf(date)}`,
    };
  });
const PLAN_NAME = "Half marathon plan";
const trainingPlan = (today: string): TrainingPlan => ({ today, name: PLAN_NAME, workouts: plannedRuns(today, today, 7) });

const partOf = (exercise: string | null): Part | null => byKey(exercise)?.part ?? null;
function planning(now: Now): Planning {
  const { today } = now;
  const monday = addDays(today, -((weekdayOf(today) + 6) % 7));
  const gym = new Map(workouts(now).map((w) => [w.date, w]));
  const recent = activities(today, 35);
  const runs = recent.filter((a) => a.type === "running");
  const month = runs.filter((a) => daysBetween(a.date, today) < 30);
  const far = (a: Activity) => parseFloat(a.distance ?? "0");
  const sets = workouts(now).flatMap((w) => w.sets.map((s) => ({ ...s, ago: daysBetween(w.date, today) })));
  const count = (part: Part, from: number, to: number) => sets.filter((s) => s.part === part && s.ago >= from && s.ago < to).length;
  return {
    today,
    name: PLAN_NAME,
    garmin: plannedRuns(today, monday, 14),
    done: recent.map((a) => {
      const lifted = a.type === "strength_training" ? gym.get(a.date) : undefined;
      return {
        date: a.date,
        kind: a.type === "running" ? "run" : a.type === "strength_training" ? "gym" : a.type,
        name: a.name,
        minutes: Math.round(a.seconds / 60),
        distance_km: a.distance ? far(a) : null,
        parts: [...new Set((lifted?.sets ?? []).flatMap((s) => partOf(s.exercise) ?? []))],
        workout_id: lifted?.id ?? null,
        activity_id: a.id,
      };
    }),
    readiness: { date: today, value: readinessOn(today, today) },
    load: {
      longest_run_km: Math.max(0, ...month.map(far)) || null,
      longest_run_min: Math.max(0, ...month.map((a) => Math.round(a.seconds / 60))) || null,
      run_km: [4, 3, 2, 1].map((w) => {
        const start = addDays(monday, -7 * w);
        return Math.round(runs.filter((a) => a.date >= start && a.date < addDays(start, 7)).reduce((sum, a) => sum + far(a), 0) * 10) / 10;
      }),
      easy_share: 74,
      sets: Object.fromEntries(PARTS.map((p) => [p, count(p, 0, 7)])),
      usual_sets: Object.fromEntries(PARTS.map((p) => [p, count(p, 7, 35) / 4])),
      one_rep_max: Object.fromEntries(EXERCISES.map((e) => [e.exercise, Math.max(0, ...sets.filter((s) => s.exercise === e.exercise && s.ago < 56).map((s) => oneRep(s) ?? 0))])),
      hrv: { now: 54, low: 50, high: 61, state: "usual" },
      resting_hr: { now: 51, low: 50, high: 53, state: "usual" },
      sleep_h: 7.2,
    },
    race: raceAhead(now),
    exercises: exercises(now),
    about: about(today).sections,
  };
}

const bodyDays = (today: string, back: number): BodyDay[] =>
  days(today, Math.min(back, HISTORY_DAYS))
    .reverse()
    .map((date) => ({ date, asleep_s: Math.round(sleptBefore(date) * 3600), trained_s: sessionOn(date)?.seconds ?? 0 }));

function activityInFull(a: Activity, now: Now): ActivityDetail {
  const s = sessionOn(a.date)!;
  const km = s.km ?? 0;
  const running = s.type === "running";
  const ride = s.type === "cycling";
  const usual = activities(now.today).filter((o) => o.type === a.type && o.date < a.date).slice(0, 10);
  const middle = (pick: (day: string) => number) => usual.map((o) => pick(o.date)).sort((x, y) => x - y)[Math.floor(usual.length / 2)];
  const usualOr = (say: (n: number) => string, pick: (s: Session) => number) => (usual.length > 2 ? say(middle((d) => pick(sessionOn(d)!))) : null);
  const speed = (pace: number) => (ride ? `${(3600 / pace).toFixed(1)} km/h` : `${clock(pace)} /km`);
  const steps = Array.from({ length: 160 }, (_, i) => i);
  const trace = (metric: string, label: string, value: (i: number) => number, text: (v: number) => string) => ({
    metric,
    label,
    points: steps.map((i) => {
      const at = Number(((km * i) / 159).toFixed(3));
      return { at, where: `${at.toFixed(2)} km`, value: value(i), text: text(value(i)) };
    }),
  });
  // Each lap drifts around the day's pace; the last one is the quickest.
  const laps = running ? Array.from({ length: Math.floor(km) }, (_, i) => Math.round(s.pace + 6 - (12 * i) / Math.max(1, km - 1) + (chance(a.date, 20 + i) - 0.5) * 8)) : [];
  const quickest = Math.min(...laps);
  const shares = s.hr > 150 ? [4, 14, 34, 43, 5] : s.hr > 130 ? [6, 38, 46, 10, 0] : [31, 47, 19, 3, 0];
  const zoneNames = ["Warm-up", "Easy", "Aerobic", "Threshold", "Maximum"];
  const zoneRanges = ["95–113 bpm", "114–132 bpm", "133–151 bpm", "152–170 bpm", "171 bpm and up"];
  return {
    ...a,
    type_label: LABELS[a.type],
    time: "07:10",
    workout_id: a.type === "strength_training" ? (workouts(now).find((w) => w.id === workoutId(a.date))?.id ?? null) : null,
    removed_workout_id: a.type === "strength_training" && now.changes.removed.includes(workoutId(a.date)) ? workoutId(a.date) : null,
    figures: [
      ...(km ? [{ label: "Distance", value: `${km.toFixed(2)} km`, usual: usualOr((n) => `${n.toFixed(2)} km`, (o) => o.km ?? 0) }] : []),
      { label: "Time", value: clock(s.seconds), usual: usualOr(clock, (o) => o.seconds) },
      ...(km ? [{ label: ride ? "Speed" : "Pace", value: speed(s.pace), usual: usualOr(speed, (o) => o.pace) }] : []),
      { label: "Average heart rate", value: `${s.hr} bpm`, usual: usualOr((n) => `${n} bpm`, (o) => o.hr) },
      { label: "Highest heart rate", value: `${s.hr + 17} bpm`, usual: null },
    ],
    usual_of: usual.length,
    records: [],
    laps: laps.map((lap, i) => ({
      number: i + 1,
      distance: "1.00 km",
      time: clock(lap),
      speed: `${clock(lap)} /km`,
      avg_hr: `${s.hr - 6 + Math.round((12 * i) / laps.length)} bpm`,
      fastest: lap === quickest && laps.indexOf(lap) === i,
    })),
    zones: shares.map((percent, i) => ({
      zone: i + 1,
      name: zoneNames[i],
      range: zoneRanges[i],
      time: clock((s.seconds * percent) / 100),
      percent,
    })),
    traces: km
      ? [
          trace("heart_rate", "Heart rate", (i) => Math.round(s.hr - 34 * Math.exp(-i / 14) + 5 * Math.sin(i / 9) + i / 30), (v) => `${v} bpm`),
          trace(ride ? "speed" : "pace", ride ? "Speed" : "Pace", (i) => (ride ? 3600 / s.pace + 3 * Math.sin(i / 11) : s.pace + 15 * Math.sin(i / 14)), (v) => (ride ? `${v.toFixed(1)} km/h` : `${clock(v)} /km`)),
          trace("elevation", "Elevation", (i) => 14 + 9 * Math.sin(i / 20 + numberOf(a.date)), (v) => `${Math.round(v)} m`),
        ]
      : [],
    route: km
      ? Array.from({ length: 90 }, (_, i) => {
          const t = (i / 89) * 5.6;
          const turn = numberOf(a.date) % 5;
          return `${i ? "L" : "M"}${(190 + (118 + 22 * Math.sin(3 * t + turn)) * Math.cos(t)).toFixed(1)} ${(150 + (88 + 16 * Math.cos(2 * t + turn)) * Math.sin(t)).toFixed(1)}`;
        }).join(" ")
      : null,
    note: running ? "A steady effort: you went as far per heartbeat in the second half as in the first." : null,
    pending: false,
    uploaded: false,
  };
}

const stat = (value: number): Stat => ({ value: Math.round(value), coverage: 1, trusted: true, progress: null });
const strengthOn = (day: string, today: string) => 57 - daysBetween(day, today) * 0.09;
const staminaOn = (day: string, today: string) => 64 - daysBetween(day, today) * 0.12;
const statsOn = (day: string, today: string): BodyStats => ({
  as_of: day,
  strength: stat(strengthOn(day, today)),
  stamina: stat(staminaOn(day, today)),
});
const readinessOn = (day: string, today: string) => (day === today ? 78 : Math.round(66 + 14 * Math.sin(numberOf(day) / 5) + 6 * chance(day, 8)));

/** `count` readings, evenly spread over `span` days and ending today. */
const line = (today: string, span: number, count: number, value: (day: string) => number) =>
  Array.from({ length: count }, (_, i) => {
    const date = addDays(today, -Math.round((span * (count - 1 - i)) / (count - 1)));
    return { date, value: Math.round(value(date) * 10) / 10 };
  });

const WEEKS = 13;
const KINDS = [
  ["run", "Running", "running"],
  ["gym", "Gym", "strength_training"],
  ["ride", "Cycling", "cycling"],
] as const;

/** Each week's training, as Vitals would tell it. The last week is still running. */
function training(today: string): Trends["training"] {
  const monday = addDays(today, -((weekdayOf(today) + 6) % 7));
  const all = activities(today, WEEKS * 7);
  const weeks = Array.from({ length: WEEKS }, (_, i) => addDays(monday, (i + 1 - WEEKS) * 7)).map((start) => {
    const inWeek = all.filter((a) => a.date >= start && a.date < addDays(start, 7));
    const kinds = KINDS.map(([kind, label, type]) => {
      const some = inWeek.filter((a) => a.type === type);
      const km = some.reduce((sum, a) => sum + parseFloat(a.distance ?? "0"), 0);
      return { kind, label, km, seconds: some.reduce((sum, a) => sum + a.seconds, 0) };
    });
    const seconds = kinds.reduce((sum, k) => sum + k.seconds, 0);
    return {
      start,
      seconds,
      total: long(seconds),
      detail: kinds.flatMap((k) => (k.seconds ? `${k.label} ${long(k.seconds)}${k.km ? ` (${k.km.toFixed(1)} km)` : ""}` : [])).join(", "),
      kinds: kinds.map((k) => ({ kind: k.kind, hours: k.seconds / 3600 })),
    };
  });
  const usual = (from: number) => weeks.slice(from, from + 4).reduce((sum, w) => sum + w.seconds, 0) / 4;
  const [now, before] = [usual(WEEKS - 5), usual(WEEKS - 9)];
  const more = now - before;
  const far = Math.abs(more) >= 900;
  return {
    said: `${long(now)} a week over the last 4 full weeks, ${far ? `${long(Math.abs(more))} ${more > 0 ? "more" : "less"} than` : "about the same as"} the 4 before`,
    tone: far && more > 0 ? "good" : null,
    kinds: KINDS.map(([kind, label]) => ({ kind, label })),
    weeks,
  };
}

function trends(now: Now, span: number): Trends {
  const { today } = now;
  const then = { 30: "a month ago", 90: "3 months ago" }[span] ?? "6 months ago";
  const trend = (
    about: Pick<Trend, "key" | "group" | "label" | "about">,
    points: { date: string; value: number }[],
    text: (v: number) => string,
    /** 1 when more is better, -1 when less is. */
    better: 1 | -1,
    more: Partial<Trend> = {},
  ): Trend => {
    const change = points.at(-1)!.value - points[0].value;
    const said = text(Math.abs(change));
    const none = Math.round(Math.abs(change) * 10) < 5;
    return {
      latest: text(points.at(-1)!.value),
      said: none ? `About the same as ${then}` : `${said} ${change > 0 ? "higher" : "lower"} than ${then}`,
      tone: none ? null : change * better > 0 ? "good" : "watch",
      usual: null,
      level: null,
      level_label: null,
      points: points.map((p) => ({ ...p, text: text(p.value) })),
      ...about,
      ...more,
    };
  };
  const spread = Math.min(span, 90);
  /** A week's middle around a day, so that one short night doesn't bend the line. */
  const week = (value: (day: string) => number) => (day: string) => Array.from({ length: 7 }, (_, i) => value(addDays(day, -i))).reduce((a, b) => a + b) / 7;
  const all = workouts(now).filter((w) => daysBetween(w.date, today) <= span).reverse();
  const lifts = EXERCISES.slice(0, 3).flatMap((e) => {
    const points = all.flatMap((w) => {
      const best = Math.max(0, ...w.sets.filter((s) => s.exercise === e.exercise).map((s) => oneRep(s) ?? 0));
      return best ? [{ date: w.date, value: best }] : [];
    });
    if (points.length < 3) return [];
    const about = `What your best set each day says you could lift once. ${points.length} sessions.`;
    return [trend({ key: `lift_${e.exercise.toLowerCase()}`, group: "strength", label: e.label, about }, points, (v) => `${Math.round(v)} kg`, 1)];
  });
  const heart = trend(
    { key: "resting_hr", group: "recovery", label: "Resting heart rate", about: "It drifts down as you get fitter, and up with tiredness, illness or alcohol." },
    line(today, span, spread, week((d) => 51 + daysBetween(d, today) * 0.03 + 1.5 * Math.sin(numberOf(d) / 4))),
    (v) => `${Math.round(v)} bpm`,
    -1,
    { usual: [51, 54] },
  );
  const base = trend(
    { key: "fitness", group: "fitness", label: "Training base", about: "How much training you’ve built up over the last six weeks." },
    line(today, span, spread, (d) => 46 - daysBetween(d, today) * 0.11 + 2 * Math.sin(numberOf(d) / 6)),
    (v) => String(Math.round(v)),
    1,
  );
  const sleep = trend(
    { key: "sleep", group: "recovery", label: "Sleep", about: "Averaged over a week, so one short night doesn’t bend the line." },
    line(today, span, spread, week(sleptBefore)),
    (v) => long(Math.round(v * 60) * 60),
    1,
    { level: 7, level_label: "7 hours, the least most adults need" },
  );
  return {
    days: span,
    highlights: [heart, ...lifts.slice(0, 1), base].filter((t) => t.tone).map((t) => ({ label: t.label, said: t.said!, tone: t.tone })),
    training: training(today),
    trends: [sleep, heart, base, ...lifts],
  };
}

function statDetail(which: string, today: string): StatDetail {
  const strong = which === "strength";
  const value = strong ? strengthOn : staminaOn;
  const part = (e: (typeof EXERCISES)[number]) => {
    const best = oneRep({ weight_kg: toPlate(e.start + (e.gain * HISTORY_DAYS) / 7), reps: e.reps })!;
    const times = best / BODYWEIGHT;
    return { label: e.label, display: `${Math.round(best)} kg`, detail: `${times.toFixed(2)}× bodyweight`, points: Math.round(Math.min(95, 32 + times * 22)) };
  };
  return {
    as_of: today,
    stat: stat(value(today, today)),
    previous: Math.round(value(addDays(today, -30), today)),
    parts: strong
      ? EXERCISES.map(part)
      : [
          { label: "VO2 max", display: "51", detail: "From your runs", points: 68 },
          { label: "Weekly distance", display: "29 km", detail: "Middle of the last 6 weeks", points: 61 },
          { label: "Resting heart rate", display: "51 bpm", detail: "Middle of the last 30 days", points: 66 },
        ],
    history: line(today, 168, 24, (d) => value(d, today)),
  };
}

function about(today: string) {
  const months = Map.groupBy(activities(today), (a) => a.date.slice(0, 7));
  const monthly = [...months].slice(0, 4).map(([month, list]) => {
    const name = new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
    const runs = list.filter((a) => a.type === "running");
    const km = runs.reduce((sum, a) => sum + parseFloat(a.distance!), 0);
    return `- ${name}: ${runs.length} runs, ${Math.round(km)} km; ${list.filter((a) => a.type === "strength_training").length} gym sessions`;
  });
  const now = statsOn(today, today);
  const then = statsOn(addDays(today, -90), today);
  return {
    as_of: today,
    sections: [
      { title: "Activities, by month", lines: monthly },
      { title: "Fitness", lines: [`- Strength ${now.strength.value} of 100 (${then.strength.value} 90 days ago)`, `- Stamina ${now.stamina.value} of 100 (${then.stamina.value} 90 days ago)`] },
      { title: "Sleep and recovery", lines: ["- Last night: 7h 24m", "- Usual resting heart rate: 51 bpm", `- Readiness today: ${readinessOn(today, today)} of 100`] },
    ],
  };
}

const settingsOf = ({ today, timezone, changes }: Now): BodySettings => ({
  race_distance: "half",
  race_target_s: 6600,
  race_date: addDays(today, 47),
  bodyweight_kg: BODYWEIGHT,
  bodyweight_source: "manual",
  ...changes.settings,
  timezone,
});

const metres = (a: Activity) => Math.round(parseFloat(a.distance ?? "0") * 1000);

function raceAhead(now: Now): Race | null {
  const { race_distance: distance, race_target_s: target_s, race_date: date } = settingsOf(now);
  if (!distance || !target_s) return null;
  const label = { "5k": "5 km", "10k": "10 km", half: "Half marathon", marathon: "Marathon" }[distance];
  const start = addDays(now.today, -((weekdayOf(now.today) + 6) % 7));
  const [seconds, before] = [Math.round(target_s * 1.02), Math.round(target_s * 1.05)];
  const runs = activities(now.today).filter((a) => a.type === "running");
  const between = (from: string, to: string) => runs.filter((a) => a.date >= from && a.date < to).reduce((sum, a) => sum + metres(a), 0);
  return {
    distance,
    label,
    target_s,
    date,
    days_left: date ? daysBetween(now.today, date) : null,
    predicted: { seconds, date: now.today },
    earlier: { seconds: before, date: addDays(now.today, -56) },
    pace: "on_pace",
    week: { start, done_m: between(start, addDays(start, 7)), target_m: Math.round(between(addDays(start, -28), start) / 4), source: "usual" },
  };
}

function yearOf(year: number, now: Now): BodyYear {
  const mine = activities(now.today).filter((a) => a.date.startsWith(`${year}-`));
  const logged = workouts(now).filter((w) => w.date.startsWith(`${year}-`)).sort((a, b) => a.date.localeCompare(b.date));
  const longest = mine.filter((a) => a.type === "running").sort((a, b) => metres(b) - metres(a))[0];
  return {
    year,
    activities: mine.length,
    seconds: mine.reduce((sum, a) => sum + a.seconds, 0),
    active_days: new Set(mine.map((a) => a.date)).size,
    kinds: [...Map.groupBy(mine, (a) => a.type)].map(([type, list]) => ({
      type,
      label: LABELS[type],
      count: list.length,
      seconds: list.reduce((sum, a) => sum + a.seconds, 0),
      distance_m: list.reduce((sum, a) => sum + metres(a), 0),
    })),
    longest_run: longest ?? null,
    gym_sessions: logged.length,
    lifted_kg: Math.round(logged.reduce((sum, w) => sum + volume(w.sets), 0)),
    lifts: EXERCISES.slice(0, 3).flatMap(({ exercise, label }) => {
      const done = logged.flatMap((w) => w.sets.filter((s) => s.exercise === exercise).map((s) => ({ date: w.date, kg: s.weight_kg ?? 0, reps: s.reps })));
      if (!done.length) return [];
      const top = done.reduce((a, b) => (b.kg >= a.kg ? b : a));
      const opening = Math.max(...done.filter((s) => s.date <= addDays(done[0].date, 30)).map((s) => s.kg));
      return [{ label, weight_kg: top.kg, reps: top.reps, date: top.date, gained_kg: top.kg - opening }];
    }),
  };
}

function worldOf(now: Now): World {
  const since = (days: number) => addDays(now.today, 1 - days);
  const runs = activities(now.today).filter((a) => a.type === "running" && a.date <= now.today);
  const gym = workouts(now).filter((w) => w.date > since(28 + 1) && w.date <= now.today);
  const bestOf = (exercise: string) => {
    const done = workouts(now).flatMap((w) => (w.date < since(84) ? [] : w.sets.filter((s) => s.exercise === exercise && s.weight_kg && s.reps).map((s) => ({ date: w.date, kg: s.weight_kg! * (1 + s.reps! / 30) }))));
    if (!done.length) return [];
    const top = done.reduce((a, b) => (b.kg > a.kg ? b : a));
    return [{ weight_kg: top.kg, ratio: top.kg / (settingsOf(now).bodyweight_kg ?? BODYWEIGHT), date: top.date }];
  };
  const best = (["squat", "bench", "deadlift"] as const).flatMap((key) =>
    bestOf(EXERCISES.find((e) => e.label.toLowerCase().includes(key))!.exercise).map((l) => ({ key, ...l })),
  );
  const others = ([["press", /overhead press/i], ["pull", /row$/i]] as const).flatMap(([key, name]) => {
    const found = EXERCISES.find((e) => name.test(e.label));
    return found ? bestOf(found.exercise).map((l) => ({ key, label: found.label, ...l })) : [];
  });
  return {
    today: now.today,
    vo2max: 50.5,
    resting_hr: 54,
    active_minutes: 265,
    five_km: { seconds: 1460, source: "run", date: since(20) },
    longest_run_m: Math.max(0, ...runs.filter((r) => r.date >= since(30)).map(metres)) || null,
    lifts: best,
    other_lifts: others,
    needs_weight: false,
    pull_ups: null,
    gym_days: new Set(gym.map((w) => w.date)).size / 4,
    lifts_as_of: null,
  };
}

/** Done with nothing but the floor, so nothing to remember a weight for. */
const BODYWEIGHT_ONLY = [
  { category: "PUSH_UP", exercise: "PUSH_UP", label: "Push-up", part: "chest" },
  { category: "SIT_UP", exercise: "SIT_UP", label: "Sit-up", part: "core" },
  { category: "PLANK", exercise: "PLANK", label: "Plank", part: "core" },
  { category: "LUNGE", exercise: "LUNGE", label: "Lunge", part: "legs" },
] as const;
function exercises(now: Now): Exercise[] {
  const all = workouts(now);
  const lifts = EXERCISES.map(({ category, exercise, label, part }): Exercise => {
    const last = all.find((w) => w.sets.some((s) => s.exercise === exercise));
    const top = last && heaviest(last.sets.filter((s) => s.exercise === exercise));
    return { category, exercise, label, part, bodyweight: false, last_reps: top?.reps ?? null, last_weight_kg: top?.weight_kg ?? null };
  });
  return [...lifts, ...BODYWEIGHT_ONLY.map((e): Exercise => ({ ...e, bodyweight: true, last_reps: null, last_weight_kg: null }))];
}

/** Answers as Vitals would. Undefined means the sample has nothing to do that with. */
export function answerAsSample({ method, path: asked, body }: Ask, now: Now): Answer | undefined {
  const { today, changes } = now;
  const [path, search] = asked.split("?");
  const query = new URLSearchParams(search);
  const oneWorkout = path.match(/^\/gym\/workouts\/([^/]+)$/)?.[1];
  const oneActivity = path.match(/^\/activities\/(\d+)$/)?.[1];

  if (oneWorkout) {
    const all = workouts(now);
    const found = all.find((w) => w.id === oneWorkout);
    if (!found) return undefined;
    const others = changes.workouts.filter((w) => w.id !== oneWorkout);
    if (method === "DELETE") return { data: null, changes: { ...changes, workouts: others, removed: [...changes.removed, oneWorkout] } };
    if (method === "PUT") {
      const saved = { ...changes, workouts: [...others, { ...(body as Omit<Logged, "id">), name: (body as Logged).name ?? found.name, id: oneWorkout }] };
      return { data: workouts({ ...now, changes: saved }).find((w) => w.id === oneWorkout), changes: saved };
    }
    return { data: workoutInFull(found, all) };
  }
  if (oneActivity && method === "GET") {
    const found = activities(today).find((a) => a.id === oneActivity);
    return found && { data: activityInFull(found, now) };
  }

  const back = method === "POST" && path.match(/^\/gym\/workouts\/([^/]+)\/restore$/)?.[1];
  if (back) return { data: null, changes: { ...changes, removed: changes.removed.filter((id) => id !== back) } };

  switch (`${method} ${path}`) {
    case "GET /garmin/status":
      return { data: { connected: true, needs_login: false, trouble: null, awaiting_mfa: false, history: null, last_success_at: `${today}T00:00:00Z`, uploads: 0, apple_at: null } };
    case "GET /today":
      return {
        data: {
          date: today,
          score: { value: readinessOn(today, today), trusted: true, caption: "Good to train" },
          headlines: [
            { key: "sleep", label: "Sleep", value: "7h 24m", meta: "92% efficiency" },
            { key: "resting_hr", label: "Resting heart rate", value: "51 bpm", meta: "Your usual" },
          ],
          brief: { body: "You slept well and your resting heart rate is where it usually is. A harder session would be fine today." },
          sync_warning: null,
          empty_reason: null,
        },
      };
    case "GET /stats": {
      return { data: statsOn(query.get("date") ?? today, today) };
    }
    case "GET /stats/strength":
    case "GET /stats/stamina":
      return { data: statDetail(path.split("/")[2], today) };
    case "GET /activities":
      if (query.get("date")) {
        const [from, to] = [query.get("date")!, query.get("until") ?? query.get("date")!];
        return { data: { activities: activities(today).filter((a) => a.date >= from && a.date <= to) } };
      }
      return { data: { activities: activities(today, 7) } };
    case "GET /activities/log": {
      const [type, before] = [query.get("type"), query.get("before")];
      const all = activities(today);
      const lifts = new Map(workouts(now).map((w) => [w.date, w.volume_kg]));
      const some = all
        .filter((a) => (!type || a.type === type) && (!before || a.started_at < before))
        .map((a) => (a.type === "strength_training" ? { ...a, volume_kg: lifts.get(a.date) ?? null } : a));
      const types = [...Map.groupBy(all, (a) => a.type)].map(([t, list]) => ({ type: t, label: LABELS[t], count: list.length }));
      return { data: { activities: some.slice(0, 50), more: some.length > 50, types } };
    }
    case "GET /trends": {
      // Asked for more than there is: what there is, under the name it was asked by.
      const days = Number(query.get("days")) || 90;
      return { data: { ...trends(now, Math.min(days, HISTORY_DAYS)), days } };
    }
    case "GET /about":
      return { data: about(today) };
    case "GET /days":
      return { data: { days: bodyDays(today, Number(query.get("days")) || HISTORY_DAYS) } };
    case "GET /training-plan":
      return { data: trainingPlan(today) };
    case "GET /race":
      return { data: raceAhead(now) };
    case "GET /year":
      return { data: yearOf(Number(query.get("year")), now) };
    case "GET /world":
      return { data: worldOf(now) };
    case "GET /gym/trained":
      return { data: trained(now) };
    case "GET /planning":
      return { data: planning(now) };
    case "GET /body/settings":
      return { data: settingsOf(now) };
    case "PUT /body/settings": {
      const saved = { ...changes, settings: { ...changes.settings, ...(body as Partial<BodySettings>) } };
      return { data: settingsOf({ ...now, changes: saved }), changes: saved };
    }
    case "GET /gym/workouts": {
      const before = query.get("before");
      const limit = Number(query.get("limit")) || 20;
      const some = workouts(now).filter((w) => !before || w.date < before);
      return { data: { workouts: some.slice(0, limit), more: some.length > limit } };
    }
    case "POST /gym/workouts": {
      const made = { ...(body as Omit<Logged, "id">), id: crypto.randomUUID() };
      const saved = { ...changes, workouts: [...changes.workouts, made] };
      return { data: workouts({ ...now, changes: saved }).find((w) => w.id === made.id), changes: saved };
    }
    case "GET /gym/exercises":
      return { data: exercises(now) };
    case "GET /uploads":
      return { data: { starts: [] } };
    case "POST /sync/today":
      return { data: { state: "recent", sessions: 0, next_check_at: null, detail: null } };
  }
  return undefined;
}

/** For the skills of a sample account: minutes of one kind of training, by day. */
export const sampleMinutes = (today: string, type: "running" | "strength_training") =>
  new Map(activities(today).filter((a) => a.type === type).map((a) => [a.date, Math.round(a.seconds / 60)]));

/** What Strength and Stamina were on a day, for the outline of 90 days ago. */
export const sampleStats = (day: string, today: string) => ({
  strength: Math.round(strengthOn(day, today)),
  stamina: Math.round(staminaOn(day, today)),
});
