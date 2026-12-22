import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { canSeal, open, seal } from "./secrets";

beforeEach(() => vi.stubEnv("APP_ENCRYPTION_KEY", "k".repeat(32)));
afterEach(() => vi.unstubAllEnvs());

it("opens what it sealed, and nothing else", () => {
  const sealed = seal("123456789", "ibkr:ada");
  expect(sealed).not.toContain("123456789");
  expect(seal("123456789", "ibkr:ada")).not.toBe(sealed);
  expect(open(sealed, "ibkr:ada")).toBe("123456789");
  expect(() => open(sealed, "ibkr:bob")).toThrow();
  vi.stubEnv("APP_ENCRYPTION_KEY", "x".repeat(32));
  expect(() => open(sealed, "ibkr:ada")).toThrow();
});

it("refuses a missing or short key", () => {
  vi.stubEnv("APP_ENCRYPTION_KEY", "short");
  expect(canSeal()).toBe(false);
  expect(() => seal("x", "y")).toThrow(/APP_ENCRYPTION_KEY/);
});
