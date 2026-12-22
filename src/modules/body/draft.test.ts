import { beforeEach, expect, it, vi } from "vitest";
import { ACTIVE_USER_KEY } from "@/lib/settings";
import { dropDraft } from "@/lib/ui/drafts";
import { keepWorkout, readWorkout, WORKOUT } from "./draft";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  store.set(ACTIVE_USER_KEY, "ada");
  vi.stubGlobal("window", {});
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
});

const draft = {
  day: "2026-12-22",
  source: null,
  date: "2026-12-22",
  minutes: null,
  blocks: [
    { key: 1, category: "SQUAT", exercise: "BACK_SQUAT", label: "Back squat", sets: [{ key: 2, reps: 5, weight: 60, seconds: null }] },
  ],
};

it("gives back today's unfinished workout, with keys of its own", () => {
  keepWorkout(draft);
  const back = readWorkout("2026-12-22");
  expect(back?.blocks[0].sets[0]).toMatchObject({ reps: 5, weight: 60 });
  expect(back?.blocks[0].key).not.toBe(back?.blocks[0].sets[0].key);
});

it("keeps nothing from another day, another person, or once dropped", () => {
  keepWorkout(draft);
  expect(readWorkout("2026-12-23")).toBeNull();
  store.set(ACTIVE_USER_KEY, "bo");
  expect(readWorkout("2026-12-22")).toBeNull();
  store.set(ACTIVE_USER_KEY, "ada");
  dropDraft(WORKOUT);
  expect(readWorkout("2026-12-22")).toBeNull();
});

it("ignores something unreadable", () => {
  keepWorkout(draft);
  for (const key of store.keys()) if (key.startsWith("draft.")) store.set(key, "{oops");
  expect(readWorkout("2026-12-22")).toBeNull();
});
