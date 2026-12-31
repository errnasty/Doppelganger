
/** Today as YYYY-MM-DD where the browser is. */
export function localToday(now = new Date()): string {
  return now.toLocaleDateString("en-CA");
}

/** "42:30" or "1:45:00" to seconds; "45" is minutes. Null when it isn't a time. */
export const RACE_DISTANCES = [
  { value: "5k", label: "5 km" },
  { value: "10k", label: "10 km" },
  { value: "half", label: "Half marathon" },
  { value: "marathon", label: "Marathon" },
];

/** `shortest`: anything quicker is a typing mistake. A 2.4 km can take well under the ten minutes of a race. */
export function parseRaceTime(text: string, shortest = 600): number | null {
  const parts = text.trim().split(":");
  if (parts.length > 3 || !parts.every((p) => /^\d{1,3}$/.test(p))) return null;
  const [a, b = 0, c] = parts.map(Number);
  if (b > 59 || (c !== undefined && c > 59)) return null;
  const seconds = c === undefined ? a * 60 + b : a * 3600 + b * 60 + c;
  return seconds >= shortest && seconds <= 43_200 ? seconds : null;
}

export function formatRaceTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}
