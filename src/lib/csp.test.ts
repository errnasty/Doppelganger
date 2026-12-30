import { afterEach, expect, it, vi } from "vitest";
import { contentPolicy } from "./csp";

afterEach(() => vi.unstubAllEnvs());
const part = (policy: string, name: string) => policy.split("; ").find((p) => p.startsWith(`${name} `));

it("names what may run, and nothing else, once a page has a number", () => {
  vi.stubEnv("NODE_ENV", "production");
  expect(part(contentPolicy("'nonce-abc'"), "script-src")).toBe("script-src 'self' 'nonce-abc'");
  expect(part(contentPolicy(), "script-src")).toBe("script-src 'self' 'unsafe-inline'");
});

it("lets a page talk to this app only, and nobody frame it", () => {
  const policy = contentPolicy();
  expect(part(policy, "connect-src")).toBe("connect-src 'self'");
  expect(part(policy, "frame-ancestors")).toBe("frame-ancestors 'none'");
  expect(part(policy, "object-src")).toBe("object-src 'none'");
  expect(policy).not.toContain("unsafe-eval");
});
