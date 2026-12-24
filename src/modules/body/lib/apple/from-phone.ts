import { z } from "zod";
import { appleSport, Collector, moment, toCalories, toKg, toMetres, type AppleDay, type AppleNight, type AppleWorkout, type Metric, type Stage } from "./collect";

export type FromPhone = { days: AppleDay[]; nights: AppleNight[]; workouts: AppleWorkout[] };

const number = z.coerce.number().finite();
const amount = z.object({ qty: number, units: z.string().optional() }).nullish().catch(null);
const list = z.array(z.record(z.string(), z.unknown())).catch([]);
/** What the Health Auto Export app sends. Fields this app has no use for are dropped unread. */
const autoExport = z.object({
  data: z.object({
    metrics: z.array(z.object({ name: z.string(), units: z.string().nullish(), data: list })).catch([]),
    workouts: list.optional(),
  }),
});
/** What someone's own Shortcut can send: one flat day. */
const oneDay = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}/).transform((d) => d.slice(0, 10)).optional(),
  resting_heart_rate: number.optional().catch(undefined),
  hrv: number.optional().catch(undefined),
  steps: number.optional().catch(undefined),
  weight_kg: number.optional().catch(undefined),
  body_fat: number.optional().catch(undefined),
  vo2_max: number.optional().catch(undefined),
});

const NAMES: Record<string, Metric> = {
  resting_heart_rate: "resting_hr",
  heart_rate_variability: "hrv_ms",
  step_count: "steps",
  weight_body_mass: "weight_kg",
  body_fat_percentage: "body_fat_pct",
  vo2_max: "vo2max",
};
const STAGES: Record<string, Stage> = { deep: "deep", rem: "rem", core: "light", asleep: "asleep", unspecified: "asleep", awake: "awake" };

const n = (v: unknown) => (typeof v === "number" || (typeof v === "string" && v.trim()) ? Number(v) : NaN);
const words = (v: unknown) => (typeof v === "string" ? v : undefined);

/** Turns a delivery into days, nights and workouts. Null when it's in no form known here. */
export function fromPhone(body: unknown, today: string): FromPhone | null {
  const sent = autoExport.safeParse(body);
  if (!sent.success) return flatDay(body, today);
  const found = new Collector();
  for (const { name, units, data } of sent.data.data.metrics) {
    const metric = NAMES[name];
    if (metric) {
      for (const point of data) {
        const at = moment(point.date);
        const value = n(point.qty ?? point.Avg);
        if (at) found.reading(metric, at, metric === "weight_kg" ? toKg(value, units ?? undefined) : value, words(point.source));
      }
    } else if (name === "sleep_analysis") data.forEach((point) => sleep(found, point));
  }
  const workouts = (sent.data.data.workouts ?? []).flatMap(workout);
  return { ...found.finish(), workouts };
}

/** One night in hours, or one stage of it with when it began and ended. */
function sleep(found: Collector, p: Record<string, unknown>) {
  const [start, end] = [moment(p.sleepStart), moment(p.sleepEnd)];
  if (start && end) {
    const hours = (key: string) => (n(p[key]) > 0 ? n(p[key]) : 0);
    const staged = hours("core") + hours("deep") + hours("rem");
    const asleep = hours("totalSleep") || Math.max(hours("asleep"), staged);
    const s = (h: number) => Math.round(h * 3600);
    found.night({
      date: end.day,
      started_at: start.iso,
      ended_at: end.iso,
      asleep_s: s(asleep),
      ...(hours("deep") + hours("rem") > 0 && { deep_s: s(hours("deep")), rem_s: s(hours("rem")), light_s: s(hours("core")), awake_s: s(hours("awake")) }),
    });
    return;
  }
  const [from, to] = [moment(p.startDate), moment(p.endDate)];
  const stage = STAGES[String(p.value ?? "").toLowerCase().replace(/^asleep\s*(?=\w)/, "")];
  if (from && to && stage) found.sleep(stage, from, to, words(p.source));
}

function workout(w: Record<string, unknown>): AppleWorkout[] {
  const [from, to] = [moment(w.start), moment(w.end)];
  if (!from || !to || to.ms <= from.ms) return [];
  const read = (key: string) => amount.parse(w[key]);
  const heart = z.object({ avg: amount, max: amount }).partial().catch({}).parse(w.heartRate);
  const [distance, energy] = [read("distance"), read("activeEnergyBurned") ?? read("activeEnergy")];
  const [avg, max] = [read("avgHeartRate") ?? heart.avg, read("maxHeartRate") ?? heart.max];
  const beats = (a: typeof avg) => (a && a.qty >= 20 && a.qty <= 250 ? Math.round(a.qty) : undefined);
  const metres = distance ? toMetres(distance.qty, distance.units) : 0;
  const calories = energy ? toCalories(energy.qty, energy.units) : 0;
  return [
    {
      started_at: from.iso,
      seconds: (to.ms - from.ms) / 1000,
      type: appleSport(words(w.name))?.slice(0, 64),
      ...(metres > 0 && metres <= 5_000_000 && { metres }),
      ...(calories > 0 && calories <= 20_000 && { calories }),
      ...(beats(avg) && { avg_hr: beats(avg) }),
      ...(beats(max) && { max_hr: beats(max) }),
    },
  ];
}

function flatDay(body: unknown, today: string): FromPhone | null {
  const day = oneDay.safeParse(body);
  if (!day.success) return null;
  const { date = today, resting_heart_rate, hrv, steps, weight_kg, body_fat, vo2_max } = day.data;
  const found = new Collector();
  const at = moment(`${date}T12:00:00Z`);
  const said = { resting_hr: resting_heart_rate, hrv_ms: hrv, steps, weight_kg, body_fat_pct: body_fat, vo2max: vo2_max };
  for (const [metric, value] of Object.entries(said)) if (at && value) found.reading(metric as Metric, at, value);
  const { days, nights } = found.finish();
  return days.length ? { days, nights, workouts: [] } : null;
}
