import { hasKept, keep, keptValue } from "@/lib/ui/kept";

// What figures were when they were last on screen, so that a changed one can
// move from there. Gone when the app is closed, and on signing in or out.

/** What `name` last was, if it has been shown and was something else. Remembers `now` for next time. */
export function lastSeen<T>(name: string, now: T): T | undefined {
  const before = hasKept("seen", name) ? (keptValue("seen", name) as T) : undefined;
  keep("seen", { [name]: now });
  return before === now ? undefined : before;
}
