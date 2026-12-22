/**
 * Apple Health keeps every single measurement, from every device. Vitals wants
 * one figure a day and one sleep a night, so both ways in, the export and the
 * phone's own deliveries, put what they read through here.
 */

export type AppleDay = { date: string } & Partial<Record<Metric, number>>;
export type AppleNight = {
  /** The morning it ended. */
  date: string;
  started_at: string;
  ended_at: string;
  asleep_s: number;
  deep_s?: number;
  rem_s?: number;
  light_s?: number;
  awake_s?: number;
};
export type AppleWorkout = {
  started_at: string;
  seconds: number;
  type?: string;
  metres?: number;
  avg_hr?: number;
  max_hr?: number;
  calories?: number;
};

export type Metric = "resting_hr" | "hrv_ms" | "steps" | "weight_kg" | "body_fat_pct" | "vo2max";
export type Stage = "deep" | "rem" | "light" | "asleep" | "awake";

/** What a body can do. Anything else is a slip of a finger or a sensor. */
const POSSIBLE: Record<Metric, [min: number, max: number]> = {
  resting_hr: [20, 200],
  hrv_ms: [1, 400],
  steps: [0, 200_000],
  weight_kg: [20, 400],
  body_fat_pct: [1, 75],
  vo2max: [10, 100],
};

export type Moment = { iso: string; day: string; ms: number };

/** "2026-01-01 07:00:00 +0800", as Apple writes it, or any ISO time with an offset. */
export function moment(text: unknown): Moment | null {
  if (typeof text !== "string") return null;
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*([AP]M)?\s*(?:(Z)|([+-]\d{2}):?(\d{2}))$/i.exec(text.trim());
  if (!m) return null;
  // Some phones write the hour as "7:00:00 PM" whatever they were asked for.
  const hour = m[5] ? (Number(m[2]) % 12) + (/p/i.test(m[5]) ? 12 : 0) : Number(m[2]);
  const iso = `${m[1]}T${String(hour).padStart(2, "0")}:${m[3]}:${m[4] ?? "00"}${m[6] ? "Z" : `${m[7]}:${m[8]}`}`;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : { iso, day: m[1]!, ms };
}

export const toKg = (n: number, unit = "kg") => (/^lb/i.test(unit) ? n * 0.45359237 : /^st/i.test(unit) ? n * 6.35029318 : /^g$/i.test(unit) ? n / 1000 : n);
export const toMetres = (n: number, unit = "m") => (/^km/i.test(unit) ? n * 1000 : /^mi/i.test(unit) ? n * 1609.344 : /^yd/i.test(unit) ? n * 0.9144 : /^ft/i.test(unit) ? n * 0.3048 : n);
export const toCalories = (n: number, unit = "kcal") => (/^kj/i.test(unit) ? n / 4.184 : n);

/** Vitals knows Garmin's names for sports. One it doesn't know keeps Apple's. */
export function appleSport(name = ""): string | undefined {
  const plain = name.replace(/^HKWorkoutActivityType/, "").replace(/([a-z])([A-Z])/g, "$1 $2").trim();
  const known: [RegExp, string][] = [
    [/strength/i, "strength_training"],
    [/(indoor|treadmill) run/i, "treadmill_running"],
    [/\brun/i, "running"],
    [/indoor (cycl|bik)/i, "indoor_cycling"],
    [/cycl|\bbik/i, "cycling"],
    [/open water/i, "open_water_swimming"],
    [/swim/i, "lap_swimming"],
    [/\bwalk/i, "walking"],
    [/hik/i, "hiking"],
  ];
  return known.find(([word]) => word.test(plain))?.[1] ?? (plain || undefined);
}

type Night = AppleNight & { staged: boolean };
type Piece = { stage: Stage; from: Moment; to: Moment };
/** Awake longer than this in bed, and it was two sleeps. */
const GAP = 2 * 3_600_000;
/** Shorter than this is a nap, or a watch put on at 5 am: no sign of how the night went. */
const LEAST = 3 * 3_600_000;

export class Collector {
  private latest = new Map<string, { at: number; value: number }>();
  private hrv = new Map<string, { sum: number; n: number }>();
  /** Day, then device: a phone and a watch both count the same walk. */
  private steps = new Map<string, Map<string, number>>();
  private sleeps = new Map<string, Piece[]>();
  private whole: Night[] = [];

  reading(metric: Metric, at: Moment, value: number, source = "") {
    if (!Number.isFinite(value)) return;
    if (metric === "steps") {
      const day = this.steps.get(at.day) ?? new Map<string, number>();
      this.steps.set(at.day, day.set(source, (day.get(source) ?? 0) + value));
      return;
    }
    const n = metric === "body_fat_pct" && value <= 1 ? value * 100 : value;
    const [min, max] = POSSIBLE[metric];
    if (n < min || n > max) return;
    if (metric === "hrv_ms") {
      const day = this.hrv.get(at.day) ?? { sum: 0, n: 0 };
      this.hrv.set(at.day, { sum: day.sum + n, n: day.n + 1 });
      return;
    }
    const key = `${metric} ${at.day}`;
    if ((this.latest.get(key)?.at ?? -Infinity) <= at.ms) this.latest.set(key, { at: at.ms, value: n });
  }

  sleep(stage: Stage, from: Moment, to: Moment, source = "") {
    if (to.ms <= from.ms || to.ms - from.ms > 86_400_000) return;
    const pieces = this.sleeps.get(source);
    if (pieces) pieces.push({ stage, from, to });
    else this.sleeps.set(source, [{ stage, from, to }]);
  }

  /** A night already added up by whoever sent it. */
  night(night: AppleNight) {
    const lasted = Date.parse(night.ended_at) - Date.parse(night.started_at);
    if (night.asleep_s * 1000 < LEAST || lasted <= 0 || lasted > 86_400_000 || night.asleep_s * 1000 > lasted + 60_000) return;
    this.whole.push({ ...night, staged: night.deep_s !== undefined });
  }

  finish(): { days: AppleDay[]; nights: AppleNight[] } {
    const days = new Map<string, AppleDay>();
    const put = (date: string, metric: Metric, value: number) => {
      const day = days.get(date) ?? { date };
      day[metric] = Math.round(value * 100) / 100;
      days.set(date, day);
    };
    for (const [key, { value }] of this.latest) {
      const [metric, date] = key.split(" ") as [Metric, string];
      put(date, metric, value);
    }
    for (const [date, { sum, n }] of this.hrv) put(date, "hrv_ms", sum / n);
    for (const [date, devices] of this.steps) {
      const most = Math.round(Math.max(...devices.values()));
      if (most <= POSSIBLE.steps[1]) put(date, "steps", most);
    }

    // Stages say more than a bare length, and a night more than a nap.
    const better = (a: Night, b: Night) => (a.staged === b.staged ? a.asleep_s > b.asleep_s : a.staged);
    const best = new Map<string, Night>();
    for (const night of [...this.whole, ...[...this.sleeps.values()].flatMap(nightsFrom)]) {
      const now = best.get(night.date);
      if (!now || better(night, now)) best.set(night.date, night);
    }
    const byDate = (a: { date: string }, b: { date: string }) => (a.date < b.date ? -1 : 1);
    return {
      days: [...days.values()].sort(byDate),
      nights: [...best.values()].map(({ staged: _, ...night }) => night).sort(byDate),
    };
  }
}

/** Milliseconds covered by these pieces, counting an overlap once. */
function covered(pieces: Piece[]): number {
  let [total, until] = [0, -Infinity];
  for (const { from, to } of pieces) {
    if (to.ms <= until) continue;
    total += to.ms - Math.max(from.ms, until);
    until = to.ms;
  }
  return total;
}

/** One device's pieces of sleep, put together into nights. */
function nightsFrom(pieces: Piece[]): Night[] {
  const nights: Piece[][] = [];
  let until = -Infinity;
  for (const piece of pieces.filter((p) => p.stage !== "awake").sort((a, b) => a.from.ms - b.from.ms)) {
    if (piece.from.ms - until > GAP) nights.push([]);
    nights.at(-1)!.push(piece);
    until = Math.max(until, piece.to.ms);
  }
  const awake = pieces.filter((p) => p.stage === "awake").sort((a, b) => a.from.ms - b.from.ms);
  return nights.flatMap((night) => {
    const asleep = covered(night);
    if (asleep < LEAST) return [];
    const start = night[0]!.from;
    const end = night.reduce((last, p) => (p.to.ms > last.ms ? p.to : last), start);
    if (end.ms - start.ms > 86_400_000) return [];
    const seconds = (stage: Stage) => Math.round(covered(night.filter((p) => p.stage === stage)) / 1000);
    const staged = night.some((p) => p.stage === "deep" || p.stage === "rem");
    const up = awake.filter((p) => p.from.ms >= start.ms && p.to.ms <= end.ms);
    return [
      {
        date: end.day,
        started_at: start.iso,
        ended_at: end.iso,
        asleep_s: Math.round(asleep / 1000),
        ...(staged ? { deep_s: seconds("deep"), rem_s: seconds("rem"), light_s: seconds("light"), awake_s: Math.round(covered(up) / 1000) } : {}),
        staged,
      },
    ];
  });
}
