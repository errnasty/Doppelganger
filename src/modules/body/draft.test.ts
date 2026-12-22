import { beforeEach, expect, it, vi } from "vitest";
import { dropDraft, keepDraft, readDraft } from "./draft";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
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
  keepDraft("a", draft);
  const back = readDraft("a", "2026-12-22");
  expect(back?.blocks[0].sets[0]).toMatchObject({ reps: 5, weight: 60 });
  expect(back?.blocks[0].key).not.toBe(back?.blocks[0].sets[0].key);
});

it("keeps nothing from another day, another person, or once dropped", () => {
  keepDraft("a", draft);
  expect(readDraft("a", "2026-12-23")).toBeNull();
  expect(readDraft("b", "2026-12-22")).toBeNull();
  dropDraft("a");
  expect(readDraft("a", "2026-12-22")).toBeNull();
});

it("ignores something unreadable", () => {
  store.set("workout-draft:a", "{oops");
  expect(readDraft("a", "2026-12-22")).toBeNull();
});
