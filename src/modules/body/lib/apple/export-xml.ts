import { appleSport, Collector, moment, toCalories, toKg, toMetres, type AppleDay, type AppleNight, type Metric, type Stage } from "./collect";

/** A workout in an export. Its route, if it had one, is a GPX file beside it. */
export type ExportedWorkout = {
  start: number;
  seconds: number;
  type?: string;
  metres?: number;
  avg_hr?: number;
  max_hr?: number;
  calories?: number;
  route?: string;
};
export type HealthExport = { days: AppleDay[]; nights: AppleNight[]; workouts: ExportedWorkout[] };

const QUANTITY = "HKQuantityTypeIdentifier";
const WANTED = new Map<string, Metric>([
  [`${QUANTITY}RestingHeartRate`, "resting_hr"],
  [`${QUANTITY}HeartRateVariabilitySDNN`, "hrv_ms"],
  [`${QUANTITY}StepCount`, "steps"],
  [`${QUANTITY}BodyMass`, "weight_kg"],
  [`${QUANTITY}BodyFatPercentage`, "body_fat_pct"],
  [`${QUANTITY}VO2Max`, "vo2max"],
]);
const SLEEP = "HKCategoryTypeIdentifierSleepAnalysis";
const STAGES: Record<string, Stage> = {
  AsleepDeep: "deep",
  AsleepREM: "rem",
  AsleepCore: "light",
  AsleepUnspecified: "asleep",
  Asleep: "asleep",
  Awake: "awake",
};
/** How long to work before letting the page breathe. */
const TURN_MS = 30;

/** Waits for the page to draw and take taps. Not a timer: those crawl in a tab nobody is looking at. */
const breathe = () =>
  new Promise<void>((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });

function attr(tag: string, name: string): string | undefined {
  const from = tag.indexOf(` ${name}="`);
  if (from < 0) return undefined;
  const start = from + name.length + 3;
  return tag.slice(start, tag.indexOf('"', start));
}
const num = (text?: string) => (text ? Number(text) : NaN);

/**
 * Reads `export.xml`, which holds years of measurements and can pass a gigabyte.
 * It is never held whole: the text is cut at each "<", which XML allows nowhere
 * but at a tag, and all but a few kinds of tag are dropped unread.
 */
export async function readHealthExport(xml: ReadableStream<Uint8Array>, onRead?: (bytes: number) => void): Promise<HealthExport> {
  const found = new Collector();
  const workouts: ExportedWorkout[] = [];
  let workout: ExportedWorkout | null = null;

  const take = (text: string, at: number, next: number) => {
    if (text.startsWith("<Record ", at)) {
      // The kind comes first, so most records end here.
      const typed = text.startsWith('type="', at + 8) ? text.slice(at + 14, text.indexOf('"', at + 14)) : (attr(text.slice(at, next), "type") ?? "");
      const metric = WANTED.get(typed);
      if (!metric && typed !== SLEEP) return;
      const tag = text.slice(at, next);
      const from = moment(attr(tag, "startDate"));
      if (!from) return;
      const source = attr(tag, "sourceName");
      if (metric) {
        const value = num(attr(tag, "value"));
        found.reading(metric, from, metric === "weight_kg" ? toKg(value, attr(tag, "unit")) : value, source);
        return;
      }
      const stage = STAGES[(attr(tag, "value") ?? "").replace("HKCategoryValueSleepAnalysis", "")];
      const to = moment(attr(tag, "endDate"));
      if (stage && to) found.sleep(stage, from, to, source);
    } else if (text.startsWith("<Workout ", at)) {
      const tag = text.slice(at, next);
      const [from, to] = [moment(attr(tag, "startDate")), moment(attr(tag, "endDate"))];
      if (!from) return;
      const unit = attr(tag, "durationUnit") ?? "min";
      const lasted = num(attr(tag, "duration")) * (/^s/.test(unit) ? 1 : /^h/.test(unit) ? 3600 : 60);
      const metres = toMetres(num(attr(tag, "totalDistance")), attr(tag, "totalDistanceUnit"));
      const calories = toCalories(num(attr(tag, "totalEnergyBurned")), attr(tag, "totalEnergyBurnedUnit"));
      workout = {
        start: Math.round(from.ms / 1000),
        seconds: lasted > 0 ? lasted : to ? (to.ms - from.ms) / 1000 : 0,
        type: appleSport(attr(tag, "workoutActivityType")),
        ...(metres > 0 && { metres }),
        ...(calories > 0 && { calories }),
      };
      if (/\/>\s*$/.test(tag)) end();
    } else if (workout && text.startsWith("<WorkoutStatistics ", at)) {
      const tag = text.slice(at, next);
      const kind = (attr(tag, "type") ?? "").replace(QUANTITY, "");
      const [sum, unit] = [num(attr(tag, "sum")), attr(tag, "unit")];
      if (kind.startsWith("Distance") && sum > 0) workout.metres = toMetres(sum, unit);
      if (kind === "ActiveEnergyBurned" && sum > 0) workout.calories = toCalories(sum, unit);
      if (kind === "HeartRate") {
        const [average, most] = [num(attr(tag, "average")), num(attr(tag, "maximum"))];
        if (average > 0) workout.avg_hr = Math.round(average);
        if (most > 0) workout.max_hr = Math.round(most);
      }
    } else if (workout && text.startsWith("<FileReference ", at)) {
      workout.route = attr(text.slice(at, next), "path");
    } else if (text.startsWith("</Workout>", at)) end();
  };
  const end = () => {
    if (workout && workout.seconds > 0) workouts.push(workout);
    workout = null;
  };

  const reader = xml.getReader();
  const decoder = new TextDecoder();
  let rest = "";
  let read = 0;
  let turn = performance.now();
  for (;;) {
    const { done, value } = await reader.read();
    const text = rest + (done ? decoder.decode() : decoder.decode(value, { stream: true }));
    let at = text.indexOf("<");
    for (let next = at < 0 ? -1 : text.indexOf("<", at + 1); next >= 0; next = text.indexOf("<", next + 1)) {
      take(text, at, next);
      at = next;
    }
    rest = at < 0 ? "" : text.slice(at);
    if (done) break;
    read += value.byteLength;
    if (performance.now() - turn > TURN_MS) {
      onRead?.(read);
      await breathe();
      turn = performance.now();
    }
  }
  if (rest) take(rest, 0, rest.length);
  return { ...found.finish(), workouts };
}
