import { beforeEach, expect, it, vi } from "vitest";
import { userHash } from "@/lib/preferences/keys";

vi.mock("@/modules/mind/lib/offline/db", () => ({ clearOfflineMirror: vi.fn() }));
const { forgetPerson } = await import("./forget-person");
const { clearActiveUser, setActiveUser } = await import("@/lib/settings");

const unsubscribe = vi.fn(async () => true);
beforeEach(() => {
  unsubscribe.mockClear();
  const kept: Record<string, string> = {};
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => kept[k] ?? null,
    setItem: (k: string, v: string) => void (kept[k] = v),
    removeItem: (k: string) => void delete kept[k],
  });
  vi.stubGlobal("navigator", { serviceWorker: { getRegistration: async () => ({ pushManager: { getSubscription: async () => ({ unsubscribe }) } }) } });
  setActiveUser("ada");
});

it("stops this device's messages when its person signs out, or someone else signs in", async () => {
  await forgetPerson("bob");
  expect(unsubscribe).toHaveBeenCalledTimes(1);
  clearActiveUser();
  await forgetPerson();
  expect(unsubscribe).toHaveBeenCalledTimes(2);
});

it("leaves them on when the same person signs in again after their session ran out", async () => {
  await forgetPerson("ada");
  expect(unsubscribe).not.toHaveBeenCalled();
  expect(localStorage.getItem("app.activeUser.v1")).toBe(userHash("ada"));
});
