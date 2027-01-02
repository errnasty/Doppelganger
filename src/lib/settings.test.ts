import { beforeEach, expect, it, vi } from "vitest";
import { userHash } from "./preferences/keys";

/** One browser: the storage its tabs share, and each tab with its own copy of the code. */
let storage: Record<string, string>;
const tab = async () => {
  vi.resetModules();
  return { settings: await import("./settings"), grades: await import("../modules/mind/lib/offline/grade-queue") };
};
const of = (key: string, who: string) => `${key}.u_${userHash(who)}`;

beforeEach(() => {
  storage = {};
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal(
    "localStorage",
    new Proxy(storage, {
      get: (_, name) =>
        ({
          getItem: (k: string) => storage[k] ?? null,
          setItem: (k: string, v: string) => void (storage[k] = v),
          removeItem: (k: string) => void delete storage[k],
        })[name as "getItem"],
    }),
  );
});

it("gives what was kept without a name to the only person here", async () => {
  Object.assign(storage, { "resume.directoryItem.v1": "item", "reader.highlights.a1": "[1]", theme: "dark", "feeds.compact.v1": "1", "react-resizable-panels:x": "{}" });
  const { settings } = await tab();
  settings.setActiveUser("ada");
  expect(storage[of("resume.directoryItem.v1", "ada")]).toBe("item");
  expect(storage[of("reader.highlights.a1", "ada")]).toBe("[1]");
  expect(Object.keys(storage).filter((k) => !k.includes(".u_")).sort()).toEqual(["app.activeUser.v1", "app.prefsClaimed.v1", "feeds.compact.v1", "react-resizable-panels:x", "theme"]);
});

it("gives nobody someone else's places, and loses nothing that is only in this browser", async () => {
  Object.assign(storage, { "brief.cache.v2": "brief", "reader.highlights.a1": "[1]", [of("app.preferences.v1", "ada")]: "{}" });
  const { settings } = await tab();
  settings.setActiveUser("bob");
  expect(storage["brief.cache.v2"]).toBeUndefined();
  expect(storage[of("brief.cache.v2", "bob")]).toBeUndefined();
  settings.clearActiveUser();
  settings.setActiveUser("ada");
  expect(storage[of("reader.highlights.a1", "ada")]).toBe("[1]");
});

it("keeps a tab under the name it was opened with when another tab signs someone else in", async () => {
  const adas = await tab();
  adas.settings.setActiveUser("ada");
  const bobs = await tab();
  bobs.settings.setActiveUser("bob");
  expect(adas.settings.isStillHere()).toBe(false);
  expect(bobs.settings.isStillHere()).toBe(true);
  adas.settings.ownStorage.setItem("resume.studyTab.v1", "quiz");
  expect(bobs.settings.ownStorage.getItem("resume.studyTab.v1")).toBeNull();
});

it("never sends one person's reviews as another's, and loses none made while sending", async () => {
  const adas = await tab();
  adas.settings.setActiveUser("ada");
  adas.grades.enqueueGrade("one", 4, "r1");
  const bobs = await tab();
  bobs.settings.setActiveUser("bob");
  const send = vi.fn(async (_: { id: string }) => ({ ok: true }));
  expect(await bobs.grades.flushGrades(send)).toBe(0);
  // Her tab is still open, and would send them with his sign-in.
  expect(await adas.grades.flushGrades(send)).toBe(0);
  expect(send).not.toHaveBeenCalled();

  const back = await tab();
  back.settings.setActiveUser("ada");
  send.mockImplementationOnce(async () => {
    back.grades.enqueueGrade("two", 5, "r2");
    return { ok: true };
  });
  expect(await Promise.all([back.grades.flushGrades(send), back.grades.flushGrades(send)])).toEqual([2, 2]);
  expect(send.mock.calls.map(([g]) => g.id)).toEqual(["one", "two"]);
  expect(back.grades.pendingGradeCount()).toBe(0);
});
