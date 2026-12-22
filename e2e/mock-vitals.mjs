// Stands in for the Vitals service: canned readings and an in-memory gym log.
// Returns undefined for a path that isn't Vitals'.
import { randomUUID } from "node:crypto";

const day = (ago = 0) => new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10);
const series = (n, f) => Array.from({ length: n }, (_, i) => ({ date: day(n - 1 - i), value: f(i) }));
const LABELS = { BARBELL_BENCH_PRESS: "Bench press", BARBELL_BACK_SQUAT: "Back squat" };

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
  sets: body.sets.map((s) => ({ ...s, label: LABELS[s.exercise] ?? s.exercise, source: "manual" })),
});
const bench = (reps, weight_kg) => ({
  category: "BENCH_PRESS",
  exercise: "BARBELL_BENCH_PRESS",
  reps,
  weight_kg,
  duration_s: null,
});
let workouts = [
  view(randomUUID(), { date: day(3), minutes: 50, sets: [bench(5, 60), bench(5, 62.5)] }, { name: "Push day" }),
];
let synced = false;

export function mockVitals(method, path, body, query) {
  const one = path.match(/^\/gym\/workouts\/([^/]+)$/)?.[1];
  // Lifting 666 kg is what a broken server looks like.
  if (body?.sets?.some((set) => set.weight_kg === 666)) return [500, null];
  if (one) {
    const found = workouts.find((w) => w.id === one);
    if (!found) return [404, { detail: "no such workout" }];
    if (method === "DELETE") {
      workouts = workouts.filter((w) => w !== found);
      return [204, null];
    }
    if (method === "PUT") Object.assign(found, view(one, { ...body, name: found.name }, { from_garmin: found.from_garmin }));
    return [200, found];
  }
  switch (`${method} ${path}`) {
    case "GET /garmin/status":
      return [200, { connected: true, needs_login: false, trouble: null, awaiting_mfa: false, history: null }];
    case "GET /today":
      return [
        200,
        {
          date: day(),
          score: { value: 72, trusted: true, caption: "Good to train" },
          headlines: [{ key: "sleep", label: "Sleep", value: "7h 20m", meta: "91% efficiency" }],
          brief: { body: "You slept well and your resting heart rate is back to normal." },
          sync_warning: null,
          empty_reason: null,
        },
      ];
    case "GET /stats":
      if (query.get("date")) {
        const then = { coverage: 1, trusted: true, progress: null };
        return [200, { as_of: query.get("date"), strength: { ...then, value: 47 }, stamina: { ...then, value: 66 } }];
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
      return [
        200,
        {
          start: day(6),
          end: day(),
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
          ],
        },
      ];
    case "GET /activities/log": {
      const all = Array.from({ length: 60 }, (_, i) => {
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
      const [type, before] = [query.get("type"), query.get("before")];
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
      return [
        200,
        {
          days: 90,
          score: series(60, (i) => 60 + 15 * Math.sin(i / 6)),
          series: [{ metric: "ctl", label: "Fitness", latest: "48", points: series(60, (i) => 30 + i * 0.3) }],
        },
      ];
    case "GET /body/settings":
      return [200, settings];
    case "PUT /body/settings":
      Object.assign(settings, body, body.bodyweight_kg ? { bodyweight_source: "manual" } : {});
      return [200, settings];
    case "GET /gym/workouts":
      return [200, { workouts: [...workouts].sort((a, b) => b.date.localeCompare(a.date)), more: false }];
    case "POST /gym/workouts": {
      const made = view(randomUUID(), { ...body, name: body.name ?? "Workout" });
      workouts.push(made);
      return [201, made];
    }
    case "GET /gym/exercises":
      return [
        200,
        [
          { category: "BENCH_PRESS", exercise: "BARBELL_BENCH_PRESS", label: "Bench press", bodyweight: false, last_reps: 5, last_weight_kg: 62.5 },
          { category: "SQUAT", exercise: "BARBELL_BACK_SQUAT", label: "Back squat", bodyweight: false, last_reps: null, last_weight_kg: null },
        ],
      ];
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
