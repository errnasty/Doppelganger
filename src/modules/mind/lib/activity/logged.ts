/** Minutes of reading and studying by day that someone logged on a skill, which Home keeps. */
export type Logged = ReadonlyMap<string, number>;

/**
 * Seconds a day, from what the app measured and what was logged. The two may be
 * the same hour, so the larger counts and they're never added up.
 */
export function together(measured: ReadonlyMap<string, number>, logged: Logged = new Map()): Map<string, number> {
  const days = new Map(measured);
  for (const [day, minutes] of logged) days.set(day, Math.max(days.get(day) ?? 0, minutes * 60));
  return days;
}
