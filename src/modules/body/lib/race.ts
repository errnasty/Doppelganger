import { daysBetween } from "@/lib/days";
import type { Race } from "@/lib/vitals/types";
import { formatRaceTime } from "@/modules/body/format";

/** "1m 40s", "45s" */
export function gap(seconds: number): string {
  const [m, s] = [Math.floor(seconds / 60), Math.round(seconds % 60)];
  return [m && `${m}m`, s && `${s}s`].filter(Boolean).join(" ") || "0s";
}

/** Where they stand against their goal time, from Garmin's predictions. Null when there's nothing to go by. */
export function paceSaid({ predicted, earlier, pace, target_s, days_left }: Race): string | null {
  if (days_left !== null && days_left < 0) return "The race has been. Set the next one when you’re ready.";
  if (!predicted) return "Garmin hasn’t predicted a time for this distance lately. It does after a few runs with heart rate.";
  const now = `Garmin predicts ${formatRaceTime(predicted.seconds)} today`;
  if (pace === "there") return `${now}, so your goal is within reach already.`;
  const short = `${gap(predicted.seconds - target_s)} slower than your goal`;
  const moved = earlier ? earlier.seconds - predicted.seconds : null;
  if (moved === null) return `${now}, ${short}.`;
  const weeks = Math.round(daysBetween(earlier!.date, predicted.date) / 7);
  const lately = moved > 0 ? `You’ve gained ${gap(moved)} in ${weeks} weeks` : `It hasn’t improved in ${weeks} weeks`;
  if (pace === "on_pace") return `${now}, ${short}. ${lately}. Keep that up and you’ll make it.`;
  if (pace === "behind") return `${now}, ${short}. ${lately}${moved > 0 ? ", which isn’t quite enough by race day" : ""}.`;
  return `${now}, ${short}. ${lately}.`;
}
