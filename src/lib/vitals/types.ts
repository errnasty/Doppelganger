import { z } from "zod";

/** The parts of Vitals' answers this app reads. Unknown fields are ignored. */

export const statSchema = z.object({
  value: z.number().nullable(),
  coverage: z.number(),
  trusted: z.boolean(),
  progress: z.string().nullable(),
});
export type Stat = z.infer<typeof statSchema>;

export const statsSchema = z.object({
  as_of: z.string(),
  strength: statSchema,
  stamina: statSchema,
});
export type BodyStats = z.infer<typeof statsSchema>;

const point = z.object({ date: z.string(), value: z.number() });

export const statDetailSchema = z.object({
  as_of: z.string(),
  stat: statSchema,
  previous: z.number().nullable(),
  parts: z.array(
    z.object({ label: z.string(), display: z.string(), detail: z.string(), points: z.number() }),
  ),
  history: z.array(point),
});
export type StatDetail = z.infer<typeof statDetailSchema>;

export const activitySchema = z.object({
  id: z.string(),
  date: z.string(),
  name: z.string(),
  type: z.string(),
  started_at: z.string(),
  seconds: z.number(),
  duration: z.string(),
  distance: z.string().nullable(),
  avg_hr: z.string().nullable(),
  /** All the weight moved in a gym session. Only the list of activities has it. */
  volume_kg: z.number().nullish(),
});
export const activitiesSchema = z.object({ activities: z.array(activitySchema) });
export type Activity = z.infer<typeof activitySchema>;
export const activityLogSchema = activitiesSchema.extend({
  more: z.boolean(),
  types: z.array(z.object({ type: z.string(), label: z.string(), count: z.number() })),
});
export type ActivityLog = z.infer<typeof activityLogSchema>;

const figure = z.object({ label: z.string(), value: z.string(), usual: z.string().nullable() });
export const activityDetailSchema = activitySchema.extend({
  type_label: z.string(),
  time: z.string(),
  workout_id: z.string().nullable(),
  /** Its entry in the gym log, when that was deleted. */
  removed_workout_id: z.string().nullish(),
  figures: z.array(figure),
  /** How many earlier activities `usual` is the middle of. */
  usual_of: z.number(),
  records: z.array(figure),
  laps: z.array(
    z.object({
      number: z.number(),
      distance: z.string().nullable(),
      time: z.string(),
      speed: z.string().nullable(),
      avg_hr: z.string().nullable(),
      fastest: z.boolean(),
    }),
  ),
  zones: z.array(
    z.object({ zone: z.number(), name: z.string(), range: z.string().nullable(), time: z.string(), percent: z.number() }),
  ),
  traces: z.array(
    z.object({
      metric: z.string(),
      label: z.string(),
      points: z.array(z.object({ at: z.number(), where: z.string(), value: z.number(), text: z.string() })),
    }),
  ),
  /** An SVG path in a 380 by 300 box. Nothing but numbers and path letters is drawn. */
  route: z.string().regex(/^[MLZ\d\s,.-]+$/i).nullable().catch(null),
  note: z.string().nullable(),
  pending: z.boolean(),
  /** It came from a file, so it is this app's to delete. */
  uploaded: z.boolean().catch(false),
});
export type ActivityDetail = z.infer<typeof activityDetailSchema>;

export const activityFetchSchema = z.object({ state: z.enum(["fetched", "nothing", "not_connected", "failed"]) });
export type ActivityFetch = z.infer<typeof activityFetchSchema>;

export const todaySchema = z.object({
  date: z.string().nullable(),
  score: z.object({ value: z.number(), trusted: z.boolean(), caption: z.string() }).nullable(),
  headlines: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      value: z.string(),
      meta: z.string().nullable(),
    }),
  ),
  brief: z.object({ body: z.string() }).nullable(),
  sync_warning: z.string().nullable(),
  empty_reason: z.string().nullable(),
});

/** Garmin's planned workouts, today and the six days after it. */
export const trainingPlanSchema = z.object({
  today: z.string(),
  name: z.string().nullable(),
  workouts: z.array(
    z.object({
      date: z.string(),
      name: z.string().nullable(),
      type: z.string().nullable(),
      duration: z.string().nullable(),
      distance: z.string().nullable(),
      rest: z.boolean(),
      race: z.boolean(),
      /** The recording that did it. */
      activity_id: z.string().nullable(),
      /** Garmin's number for it, by which one the plan sent there is known. */
      workout_id: z.string().nullish(),
    }),
  ),
});
export type TrainingPlan = z.infer<typeof trainingPlanSchema>;

/** What a morning message is written from. */
export const morningSchema = z.object({
  date: z.string(),
  readiness: z.number().nullable(),
  readiness_coming: z.boolean(),
  /** What Garmin still has for the day. */
  workouts: trainingPlanSchema.shape.workouts.default([]),
});

/** Nights and training by day. A night is filed under the morning it ended on. */
export const bodyDaysSchema = z.object({
  days: z.array(z.object({ date: z.string(), asleep_s: z.number().nullable(), trained_s: z.number().nullable() })),
});
export type BodyDay = z.infer<typeof bodyDaysSchema>["days"][number];

/** Whether a change is welcome. Null for one that is neither, or none to speak of. */
const tone = z.enum(["good", "watch"]).nullable().catch(null);
export type Tone = z.infer<typeof tone>;

export const trendsSchema = z.object({
  days: z.number(),
  /** The few changes that say most. */
  highlights: z.array(z.object({ label: z.string(), said: z.string(), tone })),
  training: z
    .object({
      said: z.string().nullable(),
      tone,
      /** The most time first. */
      kinds: z.array(z.object({ kind: z.string(), label: z.string() })),
      weeks: z.array(
        z.object({
          start: z.string(),
          total: z.string(),
          detail: z.string(),
          kinds: z.array(z.object({ kind: z.string(), hours: z.number() })),
        }),
      ),
    })
    .nullable(),
  trends: z.array(
    z.object({
      key: z.string(),
      group: z.enum(["recovery", "fitness", "strength"]),
      label: z.string(),
      latest: z.string(),
      /** How it has moved since the start of the period. */
      said: z.string().nullable(),
      tone,
      /** What it means, for whoever doesn't know. */
      about: z.string().nullable(),
      /** Where this person mostly is. */
      usual: z.tuple([z.number(), z.number()]).nullable(),
      level: z.number().nullable(),
      level_label: z.string().nullable(),
      points: z.array(point.extend({ text: z.string() })),
    }),
  ),
});
export type Trends = z.infer<typeof trendsSchema>;
export type Trend = Trends["trends"][number];

export const garminStatusSchema = z.object({
  connected: z.boolean(),
  needs_login: z.boolean(),
  trouble: z.string().nullable(),
  awaiting_mfa: z.boolean(),
  history: z
    .object({ done: z.boolean(), progress: z.string().nullable() })
    .nullable()
    .catch(null),
  /** When Garmin last sent anything. Null for someone who never signed in. */
  last_success_at: z.string().nullish(),
  /** How many activities came from files instead. */
  uploads: z.number().catch(0),
  /** When Apple Health last sent anything. */
  apple_at: z.string().nullish().catch(null),
});
export type GarminStatus = z.infer<typeof garminStatusSchema>;

/** Whether anything tells this app what the person's body does: a watch, their phone, or files. */
export const hasBodyData = (g: GarminStatus) => !g.needs_login || g.uploads > 0 || Boolean(g.apple_at);

export const uploadSchema = z.object({ state: z.enum(["added", "held"]), id: z.string(), date: z.string() });
export const uploadsHeldSchema = z.object({ starts: z.array(z.number()) });
export const appleHealthSchema = z.object({ days: z.number(), nights: z.number(), workouts: z.number(), changed: z.boolean() });
export const uploadsDoneSchema = z.object({ activities: z.number() });

export const garminConnectSchema = z.object({
  status: z.enum(["connected", "mfa_required"]),
  detail: z.string(),
});

/** The parts of the body an exercise can train, from the top down. */
export const PARTS = ["chest", "shoulders", "arms", "core", "back", "legs"] as const;
export type Part = (typeof PARTS)[number];

/** The muscles an exercise can work, from the top down. */
export const MUSCLES = [
  "chest",
  "shoulders",
  "biceps",
  "triceps",
  "forearms",
  "abs",
  "obliques",
  "traps",
  "lats",
  "lower_back",
  "glutes",
  "quads",
  "hamstrings",
  "adductors",
  "calves",
] as const;
export type Muscle = (typeof MUSCLES)[number];
const muscles = z.array(z.enum(MUSCLES));

export const setSchema = z.object({
  category: z.string().nullable(),
  exercise: z.string().nullable(),
  label: z.string(),
  /** What it mainly trains. Null for an exercise the watch didn't recognise. */
  part: z.enum(PARTS).nullable().catch(null),
  reps: z.number().nullable(),
  weight_kg: z.number().nullable(),
  duration_s: z.number().nullable(),
  /** By the watch, before the next set of it. Only when one session is opened. */
  rest_s: z.number().nullish(),
});
export const workoutSchema = z.object({
  id: z.string(),
  date: z.string(),
  name: z.string(),
  started_at: z.string().nullable(),
  minutes: z.number().nullable(),
  from_garmin: z.boolean(),
  reviewed: z.boolean(),
  sets: z.array(setSchema),
  volume_kg: z.number(),
});
export const workoutDetailSchema = workoutSchema.extend({
  activity_id: z.string().nullable(),
  exercises: z.array(
    z.object({
      label: z.string(),
      sets: z.array(setSchema),
      volume_kg: z.number(),
      best: z.string().nullable(),
      one_rep_max_kg: z.number().nullable(),
      last: z.object({ workout_id: z.string(), date: z.string(), best: z.string() }).nullable(),
      change: z.string().nullable(),
      improved: z.boolean(),
      record: z.boolean(),
      main: muscles,
      also: muscles,
    }),
  ),
  /** What the whole session worked. `unknown` counts the sets of an exercise without a name. */
  muscles: z.object({ main: muscles, also: muscles, unknown: z.number() }),
});
export type WorkoutDetail = z.infer<typeof workoutDetailSchema>;
export const workoutsSchema = z.object({ workouts: z.array(workoutSchema), more: z.boolean() });
export type Workout = z.infer<typeof workoutSchema>;

/** Sets done lately, by what they train. Null for someone with no gym sessions these two months. */
export const trainedSchema = z
  .object({
    days: z.number(),
    parts: z.partialRecord(z.enum(PARTS), z.number()),
    /** Sets whose exercise isn't known, so they count towards no part. */
    unknown: z.number(),
  })
  .nullable();
export type Trained = z.infer<typeof trainedSchema>;

export const exerciseSchema = z.object({
  category: z.string(),
  exercise: z.string(),
  label: z.string(),
  bodyweight: z.boolean(),
  /** Entered as the weight of one dumbbell, and both are lifted. */
  pair: z.boolean().optional(),
  /** What it mainly trains. Null for something the watch didn't recognise. */
  part: z.enum(PARTS).nullish(),
  last_reps: z.number().nullable(),
  last_weight_kg: z.number().nullable(),
});
export type Exercise = z.infer<typeof exerciseSchema>;

export const todaySyncSchema = z.object({
  state: z.enum(["fetched", "recent", "not_connected", "failed"]),
  sessions: z.number(),
  next_check_at: z.string().nullable(),
  detail: z.string().nullable(),
});
export type TodaySync = z.infer<typeof todaySyncSchema>;

export const bodySettingsSchema = z.object({
  timezone: z.string(),
  race_distance: z.enum(["5k", "10k", "half", "marathon"]).nullable(),
  race_target_s: z.number().nullable(),
  race_date: z.string().nullable(),
  bodyweight_kg: z.number().nullable(),
  bodyweight_source: z.enum(["scale", "manual"]).nullable(),
});
export type BodySettings = z.infer<typeof bodySettingsSchema>;

const predictionSchema = z.object({ seconds: z.number(), date: z.string() }).nullable();

/** The race someone is training for. Null without a race goal. */
export const raceSchema = z
  .object({
    distance: z.enum(["5k", "10k", "half", "marathon"]),
    label: z.string(),
    target_s: z.number(),
    date: z.string().nullable(),
    days_left: z.number().nullable(),
    predicted: predictionSchema,
    earlier: predictionSchema,
    pace: z.enum(["there", "on_pace", "behind"]).nullable(),
    week: z.object({ start: z.string(), done_m: z.number(), target_m: z.number().nullable(), source: z.enum(["plan", "usual"]).nullable() }),
  })
  .nullable();
export type Race = NonNullable<z.infer<typeof raceSchema>>;

/** A reading's average over the last 7 days, against the person's own normal range. */
const usualSchema = z.object({ now: z.number(), low: z.number(), high: z.number(), state: z.enum(["low", "usual", "high"]) });

/** Everything the training plan is made from: this week and the next in Garmin's plan, and what was done. */
export const planningSchema = z.object({
  today: z.string(),
  /** What Garmin's plan is called. */
  name: z.string().nullable(),
  garmin: trainingPlanSchema.shape.workouts,
  /** The last four weeks and this one, newest first. A gym session is "gym" and any run is "run". */
  done: z.array(
    z.object({
      date: z.string(),
      kind: z.string(),
      name: z.string(),
      minutes: z.number().nullable(),
      distance_km: z.number().nullable(),
      parts: z.array(z.enum(PARTS)),
      workout_id: z.string().nullable(),
      activity_id: z.string().nullable(),
    }),
  ),
  readiness: z.object({ date: z.string(), value: z.number() }).nullable(),
  /** What their body is used to, and how it is coping. The plan's limits come from these. */
  load: z.object({
    longest_run_km: z.number().nullable(),
    longest_run_min: z.number().nullable(),
    run_km: z.array(z.number()),
    easy_share: z.number().nullable(),
    sets: z.partialRecord(z.enum(PARTS), z.number()),
    usual_sets: z.partialRecord(z.enum(PARTS), z.number()),
    one_rep_max: z.record(z.string(), z.number()),
    hrv: usualSchema.nullable(),
    resting_hr: usualSchema.nullable(),
    sleep_h: z.number().nullable(),
  }),
  race: raceSchema,
  exercises: z.array(exerciseSchema),
  /** The sentences Ask is given, for the model that writes the plan. */
  about: z.array(z.object({ title: z.string(), lines: z.array(z.string()) })),
});
export type Planning = z.infer<typeof planningSchema>;

export const watchSchema = z.object({ state: z.enum(["sent", "removed", "not_connected", "failed"]), workout_id: z.string().nullable() });

/** One year of training, added up. */
export const bodyYearSchema = z.object({
  year: z.number(),
  activities: z.number(),
  seconds: z.number(),
  active_days: z.number(),
  kinds: z.array(z.object({ type: z.string(), label: z.string(), count: z.number(), seconds: z.number(), distance_m: z.number() })),
  longest_run: activitySchema.nullable(),
  gym_sessions: z.number(),
  lifted_kg: z.number(),
  lifts: z.array(z.object({ label: z.string(), weight_kg: z.number(), reps: z.number().nullable(), date: z.string(), gained_kg: z.number().nullable() })),
});
export type BodyYear = z.infer<typeof bodyYearSchema>;

/** The figures someone is compared with the rest of the world on (src/modules/home/lib/world). */
export const worldSchema = z.object({
  today: z.string(),
  vo2max: z.number().nullable(),
  resting_hr: z.number().nullable(),
  active_minutes: z.number().nullable(),
  /** `prediction` is the watch's guess, for someone without a run this year. */
  five_km: z.object({ seconds: z.number(), source: z.enum(["run", "prediction"]), date: z.string() }).nullable(),
  longest_run_m: z.number().nullable(),
  lifts: z.array(z.object({ key: z.enum(["squat", "bench", "deadlift"]), weight_kg: z.number(), ratio: z.number(), date: z.string() })),
  other_lifts: z
    .array(z.object({ key: z.enum(["press", "pull"]), label: z.string(), weight_kg: z.number(), ratio: z.number(), date: z.string() }))
    .default([]),
  needs_weight: z.boolean(),
  pull_ups: z.object({ reps: z.number(), date: z.string() }).nullable(),
  gym_days: z.number().nullable(),
  /** The day of the last lift, when that is more than twelve weeks ago. What is known of Strength is then from before it. */
  lifts_as_of: z.string().nullable().default(null),
});
export type World = z.infer<typeof worldSchema>;

/** What a stat without a number is waiting for, in few enough words for one line beside Home's chart: "4 of 6 weeks" is progress, "bodyweight" is something to supply. */
export function waitingFor(progress: string | null): string {
  if (!progress) return "No number yet";
  return /^\d+ of /.test(progress) ? progress : `Needs ${progress === "bodyweight" ? "weight" : progress}`;
}
