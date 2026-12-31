/** "Pull-ups" and "pull up" are one exercise. */
export const words = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").map((w) => w.replace(/(?<=[a-z][^s])s$/, ""));

/** The exercise someone means. Null when none is called that, or several could be. */
export function matchExercise<T extends { label: string }>(all: T[], name: string): T | null {
  const wanted = words(name).join(" ");
  const exact = all.find((e) => words(e.label).join(" ") === wanted);
  if (exact) return exact;
  const near = all.filter((e) => words(name).every((w) => words(e.label).includes(w)));
  return near.length === 1 ? near[0] : null;
}
