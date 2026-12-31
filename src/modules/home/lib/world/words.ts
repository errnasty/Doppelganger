import type { World } from "@/lib/vitals/types";
import type { Measure, MeasureId, PartId } from "./compare";

const one = (n: number) => String(Math.round(n * 10) / 10);
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds) % 60).padStart(2, "0")}`;
const LIFTS = ["squat", "bench", "deadlift"];

const WORDS: Record<MeasureId, { label: string; show: (value: number) => string }> = {
  vo2max: { label: "VO2 max", show: one },
  five_km: { label: "5 km time", show: clock },
  resting_hr: { label: "Resting heart rate", show: (n) => `${Math.round(n)} bpm` },
  active_minutes: { label: "Active minutes a week", show: (n) => String(Math.round(n)) },
  longest_run: { label: "Longest run in 30 days", show: (n) => `${one(n / 1000)} km` },
  squat: { label: "Squat", show: (n) => `${n.toFixed(2)} × body weight` },
  bench: { label: "Bench press", show: (n) => `${n.toFixed(2)} × body weight` },
  deadlift: { label: "Deadlift", show: (n) => `${n.toFixed(2)} × body weight` },
  gym_days: { label: "Gym days a week", show: one },
  pull_ups: { label: "Most pull-ups in a set", show: String },
  days: { label: "Days a week with reading or cards", show: one },
  minutes: { label: "Minutes on those days", show: (n) => String(Math.round(n)) },
  cards: { label: "Cards up to date", show: (n) => `${Math.floor(n * 100)}%` },
};

/** A figure in words. A lift is said in kilograms, which is what's on the bar. */
export function say({ id, value }: Pick<Measure, "id" | "value">, body: World | null): { label: string; value: string; note: string | null } {
  const { label, show } = WORDS[id];
  const lift = LIFTS.includes(id) ? body?.lifts.find((l) => l.key === id) : undefined;
  if (lift) return { label, value: `${Math.round((value * lift.weight_kg) / lift.ratio)} kg`, note: show(value) };
  return { label, value: show(value), note: id === "five_km" && body?.five_km?.source === "prediction" ? "Predicted by your watch" : null };
}

export const PARTS: Record<PartId, { name: string; about: string | null; colour: string }> = {
  stamina: { name: "Stamina", about: null, colour: "var(--color-stat-stamina)" },
  strength: { name: "Strength", about: null, colour: "var(--color-stat-strength)" },
  mind: { name: "Mind", about: "Consistency, not intelligence", colour: "var(--color-stat-knowledge)" },
};

/** What a part without a rank is waiting for. */
export function missing(id: PartId, body: World | null): { text: string; href: string; action: string } {
  if (id === "mind") return { text: "Needs a day of reading or flashcards", href: "/study", action: "Open Study" };
  if (id === "stamina") return { text: "Needs a VO2 max from a watch, or a 5 km run", href: "/body/activities", action: "Open Activities" };
  if (body?.needs_weight) return { text: "Needs your body weight", href: "/body/stats/strength", action: "Add body weight" };
  return { text: "Needs a squat, bench press or deadlift with a barbell", href: "/body/gym/new", action: "Log a workout" };
}
