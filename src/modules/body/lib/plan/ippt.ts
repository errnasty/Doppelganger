import { PUSH_UPS, RUN, SIT_UPS } from "./ippt-tables";

/** The awards, by the points they take. Commandos, divers and guards need 90 for Gold. */
export const AWARDS = [
  { points: 90, label: "Gold (90 points)" },
  { points: 85, label: "Gold" },
  { points: 75, label: "Silver" },
  { points: 61, label: "Pass with incentive" },
  { points: 51, label: "Pass" },
] as const;
export const awardName = (target: number) => (target >= 85 ? "IPPT Gold" : target >= 75 ? "IPPT Silver" : "IPPT pass");

const RUN_FROM = 510;
const RUN_STEP = 10;
const group = (age: number) => Math.min(PUSH_UPS.length - 1, Math.max(0, Math.floor((age - 19) / 3)));
const counted = (row: number[], reps: number) => (reps < 1 ? 0 : row[Math.min(reps, row.length) - 1]);

export type Result = { age: number; pushUps: number; sitUps: number; runS: number };
export type Points = { pushUps: number; sitUps: number; run: number; total: number };

export function points({ age, pushUps, sitUps, runS }: Result): Points {
  const g = group(age);
  const step = Math.max(0, Math.ceil((runS - RUN_FROM) / RUN_STEP));
  const p = { pushUps: counted(PUSH_UPS[g], pushUps), sitUps: counted(SIT_UPS[g], sitUps), run: RUN[g][step] ?? 0 };
  return { ...p, total: p.pushUps + p.sitUps + p.run };
}

/** The slowest 2.4 km that reaches `target` with these push-ups and sit-ups. Null when no run does. */
export function runFor(target: number, { age, pushUps, sitUps }: Omit<Result, "runS">): number | null {
  const g = group(age);
  const need = target - counted(PUSH_UPS[g], pushUps) - counted(SIT_UPS[g], sitUps);
  const step = RUN[g].findLastIndex((p) => p >= Math.max(1, need));
  return step < 0 ? null : RUN_FROM + step * RUN_STEP;
}

/** The fewest of one exercise that reaches `target` with the rest as it is. Null when none does. */
export function repsFor(target: number, station: "pushUps" | "sitUps", result: Result): number | null {
  const now = points(result);
  const row = (station === "pushUps" ? PUSH_UPS : SIT_UPS)[group(result.age)];
  const step = row.findIndex((p) => p >= Math.max(1, target - (now.total - now[station])));
  return step < 0 ? null : step + 1;
}
