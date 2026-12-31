import { beforeEach, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/vitals/client", () => ({ vitals: vi.fn() }));
const loadActivities = vi.fn();
const loadWorkouts = vi.fn();
vi.mock("./queries", () => ({ loadActivities, loadWorkouts, loadTrends: vi.fn() }));
const { exportBody } = await import("./export");

beforeEach(() => vi.resetAllMocks());

it("reads every page of activities", async () => {
  const all = Array.from({ length: 5 }, (_, i) => ({ id: String(i), started_at: `2026-05-0${9 - i}T08:00:00Z` }));
  loadActivities.mockImplementation(async ({ before }: { before?: string }) => {
    const rest = all.filter((a) => !before || a.started_at < before);
    return { activities: rest.slice(0, 2), more: rest.length > 2 };
  });
  expect(await exportBody("someone").activities()).toEqual(all);
});

it("reads every gym session once, and stops if a page repeats", async () => {
  const all = [9, 9, 8, 7].map((d, i) => ({ id: String(i), date: `2026-05-0${d}` }));
  loadWorkouts.mockImplementation(async (before?: string) => {
    const rest = all.filter((w) => !before || w.date < before);
    return { workouts: rest.slice(0, 3), more: rest.length > 3 };
  });
  expect(await exportBody("someone").gymSessions()).toEqual(all);
  loadWorkouts.mockReset().mockResolvedValue({ workouts: all.slice(0, 1), more: true });
  expect(await exportBody("someone").gymSessions()).toHaveLength(1);
});
