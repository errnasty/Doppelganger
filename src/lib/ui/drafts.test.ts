import { beforeEach, expect, it, vi } from "vitest";
import { dropDraft, keepDraft, maybeStored, readDraft, storing } from "./drafts";

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  });
});

it("knows a draft was not stored once the answer is in, whatever it was", async () => {
  await storing("form", async () => ({ ok: false }));
  expect(maybeStored("form")).toBe(false);
  await expect(storing("form", () => Promise.reject(new Error("Enter an amount")))).rejects.toThrow();
  expect(maybeStored("form")).toBe(false);
});

it("is unsure when the page or the connection went before the answer, until the draft is dropped", async () => {
  keepDraft("form", { size: 7 });
  void storing("form", () => new Promise(() => {}));
  expect(maybeStored("form")).toBe(true);
  await expect(storing("form", () => Promise.reject(new TypeError("Failed to fetch")))).rejects.toThrow();
  expect(maybeStored("form")).toBe(true);
  expect(readDraft("form")).toEqual({ size: 7 });
  dropDraft("form");
  expect(maybeStored("form")).toBe(false);
});
