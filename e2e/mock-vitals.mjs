// Stands in for the Vitals service: canned readings and an in-memory gym log.
// Returns undefined for a path that isn't Vitals'.
import { randomUUID } from "node:crypto";

const day = (ago = 0) => new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10);
const series = (n, f) => Array.from({ length: n }, (_, i) => ({ date: day(n - 1 - i), value: f(i) }));
const PART = { BENCH_PRESS: "chest", SQUAT: "legs" };
const WORKED = {
  BENCH_PRESS: { main: ["chest"], also: ["triceps", "shoulders"] },
  SQUAT: { main: ["quads", "glutes"], also: ["hamstrings", "adductors", "lower_back"] },
};
const LABELS = { BARBELL_BENCH_PRESS: "Bench press", BARBELL_BACK_SQUAT: "Back squat" };

const EXERCISES = [
  { category: "BENCH_PRESS", exercise: "BARBELL_BENCH_PRESS", label: "Bench press", part: "chest", bodyweight: false, last_reps: 5, last_weight_kg: 62.5 },
  { category: "SQUAT", exercise: "BARBELL_BACK_SQUAT", label: "Back squat", part: "legs", bodyweight: false, last_reps: null, last_weight_kg: null },
  { category: "PUSH_UP", exercise: "PUSH_UP", label: "Push-up", part: "chest", bodyweight: true, last_reps: null, last_weight_kg: null },
];
/** Garmin's plan. Today's run is recorded already, and the 8 km is a big step from the 6 km run before it. */
const plannedRuns = () => {
  const planned = (ago, name, more) => ({ date: day(ago), name, type: "running", duration: "45m", distance: null, rest: false, race: false, activity_id: null, workout_id: null, ...more });
  return [planned(0, "Easy run", { activity_id: "1" }), planned(-1, null, { rest: true, duration: null }), planned(-3, "Tempo run", { distance: "8.0 km" }), planned(-5, "Club 10K", { race: true, distance: "10.0 km", duration: null })];
};

const settings = {
  timezone: "UTC",
  race_distance: null,
  race_target_s: null,
  race_date: null,
  bodyweight_kg: null,
  bodyweight_source: null,
};
const strength = () =>
  settings.bodyweight_kg
    ? { value: 54, coverage: 1, trusted: true, progress: null }
    : { value: null, coverage: 0, trusted: false, progress: "bodyweight" };
const stamina = { value: 61, coverage: 0.95, trusted: true, progress: null };

const view = (id, body, extra) => ({
  id,
  name: "Workout",
  started_at: null,
  from_garmin: false,
  reviewed: true,
  volume_kg: body.sets.reduce((sum, s) => sum + (s.weight_kg ?? 0) * (s.reps ?? 0), 0),
  ...body,
  ...extra,
  sets: body.sets.map((s) => ({ ...s, label: LABELS[s.exercise] ?? s.exercise, part: PART[s.category] ?? null, source: "manual" })),
});
const bench = (reps, weight_kg) => ({
  category: "BENCH_PRESS",
  exercise: "BARBELL_BENCH_PRESS",
  reps,
  weight_kg,
  duration_s: null,
});
// The older one was recorded on the watch, as activity 2.
let workouts = [
  view(randomUUID(), { date: day(3), minutes: 50, sets: [bench(5, 60), bench(5, 62.5)] }, { name: "Push day", from_garmin: true, activity_id: "2" }),
];

/** One workout as it opens: each exercise beside a session from last week. */
const inFull = (w) => ({
  activity_id: null,
  ...w,
  exercises: [...Map.groupBy(w.sets, (s) => s.label)].map(([label, sets]) => {
    const best = sets.reduce((a, b) => ((b.weight_kg ?? 0) > (a.weight_kg ?? 0) ? b : a));
    return {
      label,
      // The watch timed the rests of what it recorded.
      sets: sets.map((s, i) => ({ ...s, rest_s: w.from_garmin && i < sets.length - 1 ? 105 : null })),
      volume_kg: sets.reduce((sum, s) => sum + (s.weight_kg ?? 0) * (s.reps ?? 0), 0),
      best: `${best.weight_kg} kg × ${best.reps}`,
      one_rep_max_kg: 72.9,
      last: { workout_id: workouts[0]?.id ?? w.id, date: day(10), best: "60 kg × 5" },
      change: best.weight_kg === 60 ? null : `+${best.weight_kg - 60} kg`,
      improved: best.weight_kg > 60,
      record: best.weight_kg > 60,
      ...worked([sets[0]]),
    };
  }),
  muscles: { ...worked(w.sets), unknown: w.sets.filter((s) => !WORKED[s.category]).length },
});
function worked(sets) {
  const all = (list) => [...new Set(sets.flatMap((s) => WORKED[s.category]?.[list] ?? []))];
  const main = all("main");
  return { main, also: all("also").filter((m) => !main.includes(m)) };
}

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
/** Older activities arrive as a summary; the rest is there after the first fetch. */
const complete = new Set(["1", "2", "4"]);
let refusals = 1;
function activityInFull(a) {
  const full = complete.has(a.id);
  const ran = full && a.distance !== null;
  const km = parseFloat(a.distance ?? "0");
  const along = Array.from({ length: 160 }, (_, i) => ({ at: Number(((km * i) / 159).toFixed(3)), i }));
  const trace = (metric, label, value, text) => ({
    metric,
    label,
    points: along.map(({ at, i }) => ({ at, where: `${at.toFixed(2)} km`, value: value(i), text: text(value(i)) })),
  });
  return {
    ...a,
    type_label: a.type === "running" ? "Running" : a.type === "strength_training" ? "Strength training" : "Other",
    time: "06:00",
    workout_id: workouts.find((w) => w.activity_id === a.id)?.id ?? null,
    removed_workout_id: [...deleted.values()].find((w) => w.activity_id === a.id)?.id ?? null,
    figures: [
      ...(a.distance ? [{ label: "Distance", value: a.distance, usual: "7.50 km" }] : []),
      { label: "Time", value: "45:00", usual: "44:10" },
      ...(a.distance ? [{ label: "Pace", value: "5:37 /km", usual: "5:52 /km" }] : []),
      ...(a.avg_hr ? [{ label: "Average heart rate", value: a.avg_hr, usual: "151 bpm" }] : []),
      { label: "Highest heart rate", value: "171 bpm", usual: null },
      { label: "Aerobic effect", value: "3.4, improving", usual: null },
    ],
    usual_of: 10,
    records: a.id === "1" ? [{ label: "Fastest 5 km", value: "24:31", usual: null }] : [],
    laps: ran
      ? Array.from({ length: Math.ceil(km) }, (_, i) => ({
          number: i + 1,
          distance: "1.00 km",
          time: clock(340 - i * 4),
          speed: `${clock(340 - i * 4)} /km`,
          avg_hr: `${140 + i * 2} bpm`,
          fastest: i === Math.ceil(km) - 1,
        }))
      : [],
    zones: full
      ? [
          { zone: 1, name: "Warm-up", range: "95–113 bpm", time: "3:10", percent: 7 },
          { zone: 2, name: "Easy", range: "114–132 bpm", time: "12:40", percent: 28 },
          { zone: 3, name: "Aerobic", range: "133–151 bpm", time: "21:20", percent: 47 },
          { zone: 4, name: "Threshold", range: "152–170 bpm", time: "7:35", percent: 17 },
          { zone: 5, name: "Maximum", range: "171 bpm and up", time: "0:15", percent: 1 },
        ]
      : [],
    traces: ran
      ? [
          trace("heart_rate", "Heart rate", (i) => Math.round(120 + 35 * (1 - Math.exp(-i / 25)) + 6 * Math.sin(i / 9)), (v) => `${v} bpm`),
          trace("pace", "Pace", (i) => 335 + 22 * Math.sin(i / 14), (v) => `${clock(v)} /km`),
          trace("elevation", "Elevation", (i) => 14 + 9 * Math.sin(i / 20), (v) => `${Math.round(v)} m`),
        ]
      : [],
    route: ran
      ? Array.from({ length: 90 }, (_, i) => {
          const t = (i / 89) * 5.6;
          return `${i ? "L" : "M"}${(190 + (120 + 25 * Math.sin(3 * t)) * Math.cos(t)).toFixed(1)} ${(150 + (90 + 18 * Math.cos(2 * t)) * Math.sin(t)).toFixed(1)}`;
        }).join(" ")
      : null,
    note: ran ? "A steady effort: you went as far per heartbeat in the second half as in the first." : null,
    pending: !full,
  };
}
const activityLog = Array.from({ length: 60 }, (_, i) => {
  const [type, name, distance] = [
    ["running", "Morning run", "8.0 km"],
    ["strength_training", "Strength", null],
    ["ultimate_disc", "Ultimate Frisbee", "4.1 km"],
    ["open_water_swimming", "Open water swim at East Coast Park with the club", "1.5 km"],
  ][i % 4];
  return {
    id: String(i + 1),
    date: day(i * 3),
    name,
    type,
    started_at: `${day(i * 3)}T06:00:00Z`,
    seconds: 2700,
    duration: "45m",
    distance,
    avg_hr: i % 5 ? "148 bpm" : null,
  };
});
const hours = (h) => `${Math.floor(h)}h ${Math.round((h % 1) * 60)}m`;
function trends(days) {
  const trend = (key, group, label, n, f, text, more) => {
    const points = series(n, f).map((p) => ({ ...p, text: text(p.value) }));
    return { key, group, label, latest: points.at(-1).text, said: null, tone: null, about: null, usual: null, level: null, level_label: null, points, ...more };
  };
  const heart = { said: "4 bpm lower than 3 months ago", tone: "good" };
  const sleep = { said: "30m less than 3 months ago", tone: "watch" };
  const weeks = Array.from({ length: 13 }, (_, i) => {
    const [run, gym, ride] = [1.6 + (i % 4) * 0.5 + i * 0.06, i % 5 === 3 ? 0 : 1.5 + (i % 2) * 0.6, i % 6 === 2 ? 2 : 0];
    return {
      start: day((12 - i) * 7),
      total: hours(run + gym + ride),
      detail: [`Running ${hours(run)} (${(run * 10).toFixed(1)} km)`, gym && `Gym ${hours(gym)}`, ride && `Cycling ${hours(ride)}`].filter(Boolean).join(", "),
      kinds: [{ kind: "run", hours: run }, { kind: "gym", hours: gym }, { kind: "ride", hours: ride }],
    };
  });
  return {
    days,
    highlights: [
      { label: "Resting heart rate", ...heart },
      { label: "Bench press", said: "8 kg more than 3 months ago", tone: "good" },
      { label: "Sleep", ...sleep },
    ],
    training: {
      said: "4h 40m a week over the last 4 full weeks, 40m more than the 4 before",
      tone: "good",
      kinds: [{ kind: "run", label: "Running" }, { kind: "gym", label: "Gym" }, { kind: "ride", label: "Cycling" }],
      weeks,
    },
    trends: [
      trend("sleep", "recovery", "Sleep", 90, (i) => 7.3 - i * 0.006 + 0.3 * Math.sin(i / 5), hours, { ...sleep, level: 7, level_label: "7 hours, the least most adults need", about: "7 hours or more on 41 of 90 nights." }),
      trend("resting_hr", "recovery", "Resting heart rate", 90, (i) => 56 - i * 0.045 + Math.sin(i / 6), (v) => `${Math.round(v)} bpm`, { ...heart, usual: [52, 56], about: "It drifts down as you get fitter, and up with tiredness, illness or alcohol." }),
      trend("fitness", "fitness", "Training base", 90, (i) => 30 + i * 0.2, (v) => String(Math.round(v)), { said: "18 higher than 3 months ago", tone: "good", about: "How much training you've built up over the last six weeks." }),
      trend("lift_bench", "strength", "Bench press", 12, (i) => 64 + i * 0.7 + (i % 3), (v) => `${Math.round(v)} kg`, { said: "8 kg more than 3 months ago", tone: "good", about: "What your best set each day says you could lift once. 12 sessions." }),
    ],
  };
}
let synced = false;
/** What each person without a watch added: files, Apple Health, and sessions typed in by hand. */
const others = new Map();
const nothing = () => ({ uploads: [], typed: [], apple: { days: new Map(), nights: new Map(), at: null } });

const deleted = new Map();

/** `noWatch` is the id of someone without a Garmin watch. Everyone else shares the canned one. */
export function mockVitals(method, path, body, query, noWatch = null) {
  const garmin = noWatch === null;
  if (!others.has(noWatch)) others.set(noWatch, nothing());
  const own = others.get(noWatch);
  const { uploads, typed, apple } = own;
  const none = { value: null, coverage: 0, trusted: false, progress: "a first workout" };
  const one = path.match(/^\/gym\/workouts\/([^/]+)$/)?.[1];
  // Lifting 666 kg is what a broken server looks like.
  if (body?.sets?.some((set) => set.weight_kg === 666)) return [500, null];
  if (one) {
    const found = workouts.find((w) => w.id === one);
    if (!found) return [404, { detail: "no such workout" }];
    if (method === "DELETE") {
      workouts = workouts.filter((w) => w !== found);
      deleted.set(one, found);
      return [204, null];
    }
    if (method === "PUT") Object.assign(found, view(one, { ...body, name: found.name }, { from_garmin: found.from_garmin }));
    return [200, inFull(found)];
  }
  const back = path.match(/^\/gym\/workouts\/([^/]+)\/restore$/)?.[1];
  if (back) {
    if (!deleted.has(back)) return [404, { detail: "no such workout" }];
    workouts.push(deleted.get(back));
    deleted.delete(back);
    return [204, null];
  }
  if (path === "/about") {
    return [200, { as_of: day(), sections: [{ title: "Activities, by month", lines: ["- November 2026: 5 runs, 31 km"] }] }];
  }
  const uploaded = path.match(/^\/(?:activities|uploads)\/(file-\d+)$/)?.[1];
  if (uploaded) {
    const found = uploads.find((a) => a.id === uploaded);
    if (!found) return [404, { detail: "no such activity" }];
    if (method === "DELETE") {
      own.uploads = uploads.filter((a) => a !== found);
      return [204, null];
    }
    return [200, { ...activityInFull(found), pending: false, uploaded: true }];
  }
  const [, activity, fetching] = path.match(/^\/activities\/(\d+)(\/fetch)?$/) ?? [];
  if (activity) {
    const found = activityLog.find((a) => a.id === activity);
    if (!found) return [404, { detail: "no such activity" }];
    if (!fetching) return [200, activityInFull(found)];
    // Garmin is out the first time it is asked about activity 9.
    if (activity === "9" && refusals-- > 0) return [200, { state: "failed" }];
    complete.add(activity);
    return [200, { state: "fetched" }];
  }
  if (method === "DELETE" && path.startsWith("/garmin/workouts/")) return [200, { state: "removed", workout_id: null }];
  /** The race they train for, counted down to. */
  const race = () => {
    const { race_distance, race_target_s, race_date } = settings;
    if (!race_distance) return null;
    const days_left = race_date ? Math.round((Date.parse(race_date) - Date.parse(day())) / 86_400_000) : null;
    return {
      distance: race_distance,
      label: { "5k": "5 km", "10k": "10 km", half: "Half marathon", marathon: "Marathon" }[race_distance],
      target_s: race_target_s,
      date: race_date,
      days_left,
      predicted: { seconds: race_target_s + 100, date: day() },
      earlier: { seconds: race_target_s + 200, date: day(42) },
      pace: days_left ? "on_pace" : null,
      week: { start: day(1), done_m: 6000, target_m: 24000, source: "plan" },
    };
  };
  switch (`${method} ${path}`) {
    case "GET /garmin/status":
      return [
        200,
        { connected: garmin, needs_login: !garmin, trouble: null, awaiting_mfa: false, history: null, last_success_at: garmin ? `${day()}T00:00:00Z` : null, uploads: garmin ? 0 : uploads.length, apple_at: garmin ? null : apple.at },
      ];
    case "GET /uploads":
      return [200, { starts: uploads.map((a) => Date.parse(a.started_at) / 1000) }];
    case "POST /uploads": {
      const content = body.file && Buffer.from(body.file, "base64").toString();
      if (content && !content.includes("<gpx")) return [422, { detail: "This isn't a FIT, GPX or TCX file." }];
      const started = body.started_at ?? content.match(/<time>(.+?)<\/time>/)[1];
      const id = `file-${Date.parse(started) / 1000}`;
      if (uploads.some((a) => a.id === id)) return [200, { state: "held", id, date: started.slice(0, 10) }];
      const type = { Run: "running", "Weight Training": "strength_training" }[body.type] ?? body.guess;
      uploads.push({ ...activityLog[0], id, type, date: started.slice(0, 10), started_at: started, name: body.name ?? "Running", distance: type === "running" ? "5.0 km" : null, avg_hr: null });
      return [200, { state: "added", id, date: started.slice(0, 10) }];
    }
    case "POST /apple-health": {
      for (const kind of ["days", "nights"]) for (const row of body[kind]) apple[kind].set(row.date, row);
      apple.at = new Date().toISOString();
      const fresh = (body.workouts ?? []).filter((w) => !uploads.some((a) => a.id === `file-${Date.parse(w.started_at) / 1000}`));
      for (const w of fresh) {
        const started = new Date(w.started_at).toISOString();
        uploads.push({ ...activityLog[0], id: `file-${Date.parse(started) / 1000}`, type: w.type, name: "Running", date: started.slice(0, 10), started_at: started });
      }
      return [200, { days: body.days.length, nights: body.nights.length, workouts: fresh.length, changed: true }];
    }
    case "POST /uploads/finish":
      return [200, { activities: uploads.length, stats: { as_of: day(), strength: strength(), stamina } }];
    case "GET /today":
      if (!garmin) return [200, { date: null, score: null, headlines: [], brief: null, sync_warning: null, empty_reason: "No data yet" }];
      return [
        200,
        {
          date: day(),
          score: { value: 72, trusted: true, caption: "Good to train" },
          headlines: [
            { key: "sleep", label: "Sleep", value: "7h 20m", meta: "91% efficiency" },
            { key: "resting_hr", label: "Resting HR", value: "52 bpm", meta: null },
          ],
          brief: { body: "You slept well and your resting heart rate is back to normal." },
          sync_warning: null,
          empty_reason: null,
        },
      ];
    case "GET /stats":
      if (query.get("date")) {
        if (!garmin) return [200, { as_of: query.get("date"), strength: none, stamina: none }];
        const then = { coverage: 1, trusted: true, progress: null };
        return [200, { as_of: query.get("date"), strength: { ...then, value: 47 }, stamina: { ...then, value: 66 } }];
      }
      if (!garmin) {
        return [200, { as_of: day(), strength: typed.length ? { ...none, coverage: 0.2, progress: "1 of 6 weeks" } : none, stamina: uploads.length ? stamina : none }];
      }
      return [200, { as_of: day(), strength: strength(), stamina }];
    case "GET /stats/strength":
      return [
        200,
        {
          as_of: day(),
          stat: strength(),
          previous: 52,
          parts: [{ label: "Bench press", display: "73 kg", detail: "Bench press · 0.97× bodyweight", points: 48 }],
          history: series(12, (i) => 40 + i),
        },
      ];
    case "GET /stats/stamina":
      return [200, { as_of: day(), stat: stamina, previous: 61, parts: [], history: [] }];
    case "GET /activities":
      if (!garmin) return [200, { start: day(6), end: day(), activities: uploads.filter((a) => a.date >= day(6)) }];
      return [
        200,
        {
          start: day(6),
          end: day(),
          // Only the days asked for, as the real one does.
          activities: [
            {
              id: "1",
              date: day(),
              name: "Morning run",
              type: "running",
              started_at: `${day()}T06:00:00Z`,
              seconds: 2700,
              duration: "45m",
              distance: "8.0 km",
              avg_hr: "148 bpm",
            },
          ].filter((a) => !query?.get?.("date") || (a.date >= query.get("date") && a.date <= (query.get("until") ?? query.get("date")))),
        },
      ];
    case "GET /activities/log": {
      const [type, before] = [query.get("type"), query.get("before")];
      const all = garmin ? activityLog : uploads;
      const some = all.filter((a) => (!type || a.type === type) && (!before || a.started_at < before));
      const label = (t) => (t[0].toUpperCase() + t.slice(1)).replaceAll("_", " ");
      return [
        200,
        {
          activities: some.slice(0, 50),
          more: some.length > 50,
          types: [...new Set(all.map((a) => a.type))].map((t) => ({ type: t, label: label(t), count: 15 })),
        },
      ];
    }
    case "GET /trends":
      return [200, garmin ? trends(Number(query?.get?.("days") ?? 90)) : { days: 90, highlights: [], training: null, trends: [] }];
    // Today's run is recorded already, so Home has nothing to say about the plan.
    case "GET /training-plan":
      return [200, { today: day(), name: garmin ? "10K plan" : null, workouts: garmin ? plannedRuns() : [] }];
    case "GET /planning":
      return [
        200,
        {
          today: day(),
          name: garmin ? "10K plan" : null,
          garmin: garmin ? plannedRuns() : [],
          done: garmin ? [{ date: day(), kind: "run", name: "Easy run", minutes: 45, distance_km: 8.2, parts: [], workout_id: null, activity_id: "1" }] : [],
          readiness: garmin ? { date: day(), value: 72 } : null,
          load: {
            longest_run_km: garmin ? 6 : null,
            longest_run_min: garmin ? 45 : null,
            run_km: garmin ? [18, 20, 21, 19] : [0, 0, 0, 0],
            easy_share: garmin ? 64 : null,
            sets: garmin ? { chest: 6, legs: 3 } : {},
            usual_sets: garmin ? { chest: 9, legs: 8.5 } : {},
            one_rep_max: { BARBELL_BENCH_PRESS: 72.9 },
            hrv: garmin ? { now: 54, low: 50, high: 61, state: "usual" } : null,
            resting_hr: garmin ? { now: 51, low: 48, high: 52, state: "usual" } : null,
            sleep_h: garmin ? 7.1 : null,
          },
          race: race(),
          exercises: EXERCISES,
          about: garmin ? [{ title: "Sleep", lines: ["Slept 7.1 hours a night in the last week."] }] : [],
        },
      ];
    case "POST /garmin/workouts":
      return [200, garmin ? { state: "sent", workout_id: `sent-${body.date}` } : { state: "not_connected", workout_id: null }];
    case "GET /race":
      return [200, race()];
    case "GET /year": {
      const run = { ...activityLog[0], date: day(3), distance: "21.1 km" };
      if (!garmin) return [200, { year: Number(query.get("year")), activities: 0, seconds: 0, active_days: 0, kinds: [], longest_run: null, gym_sessions: 0, lifted_kg: 0, lifts: [] }];
      return [
        200,
        {
          year: Number(query.get("year")),
          activities: 90,
          seconds: 288_000,
          active_days: 84,
          kinds: [{ type: "running", label: "Running", count: 74, seconds: 250_000, distance_m: 812_000 }],
          longest_run: run,
          gym_sessions: 40,
          lifted_kg: 98_500,
          lifts: [{ label: "Bench press", weight_kg: 82.5, reps: 6, date: day(20), gained_kg: 12.5 }],
        },
      ];
    }
    case "GET /world": {
      const nothing = { today: day(), vo2max: null, resting_hr: null, active_minutes: null, five_km: null, longest_run_m: null, lifts: [], other_lifts: [], needs_weight: false, pull_ups: null, gym_days: null };
      if (!garmin) return [200, nothing];
      const weight = settings.bodyweight_kg;
      const lifts = weight ? [{ key: "bench", weight_kg: 73, ratio: 73 / weight, date: day(3) }] : [];
      return [200, { ...nothing, vo2max: 52, resting_hr: 55, active_minutes: 240, five_km: { seconds: 1500, source: "prediction", date: day() }, longest_run_m: 21_100, lifts, other_lifts: weight ? [{ key: "pull", label: "Lat pulldown", weight_kg: 60, ratio: 60 / weight, date: day(3) }] : [], needs_weight: !weight, gym_days: 1.5 }];
    }
    case "GET /gym/trained":
      return [200, garmin ? { days: 14, parts: { chest: 6, shoulders: 0, arms: 0, core: 0, back: 3, legs: 9 }, unknown: 2 } : null];
    case "GET /days":
      if (!garmin) return [200, { days: [] }];
      return [
        200,
        {
          days: Array.from({ length: 150 }, (_, i) => {
            const trained = (ago) => (ago * 7) % 13 < 6;
            const ago = 150 - i;
            return { date: day(ago), asleep_s: 25_000 + ((ago * 37) % 40) * 60 + (trained(ago + 1) ? 1800 : 0), trained_s: trained(ago) ? 2700 : 0 };
          }),
        },
      ];
    case "GET /body/settings":
      return [200, settings];
    case "PUT /body/settings":
      // The zone stays put: tests side by side share these settings, and one of them lives a day behind.
      Object.assign(settings, body, { timezone: settings.timezone }, body.bodyweight_kg ? { bodyweight_source: "manual" } : {});
      return [200, settings];
    case "GET /gym/workouts":
      if (!garmin) return [200, { workouts: typed, more: false }];
      return [200, { workouts: workouts.filter((w) => ![...others.values()].some((o) => o.typed.includes(w))).sort((a, b) => b.date.localeCompare(a.date)), more: false }];
    case "POST /gym/workouts": {
      const made = view(randomUUID(), { ...body, name: body.name ?? "Workout" });
      workouts.push(made);
      if (!garmin) typed.push(made);
      return [201, made];
    }
    case "GET /gym/exercises":
      return [200, EXERCISES];
    // The first pull finds a session on the watch; later ones say it was recent.
    case "POST /sync/today": {
      const state = synced ? "recent" : "fetched";
      if (!synced) {
        synced = true;
        workouts.push(
          view(
            randomUUID(),
            { date: day(), minutes: 48, sets: [bench(5, 50), bench(5, 50)] },
            { name: "Strength", from_garmin: true, reviewed: false },
          ),
        );
      }
      return [200, { state, sessions: 1, next_check_at: new Date(Date.now() + 600_000).toISOString(), detail: null }];
    }
  }
}
