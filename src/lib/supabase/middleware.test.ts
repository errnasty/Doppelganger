import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";

const renewed = vi.hoisted(() => ({ on: false, user: { id: "u", email: "ada@example.com" } as { id: string; email: string } | null, allowed: true }));
vi.mock("@supabase/ssr", () => ({
  createServerClient: (_url: string, _key: string, { cookies }: { cookies: { setAll: (all: object[]) => void } }) => ({
    renew: () => renewed.on && cookies.setAll([{ name: "sb-auth-token", value: "new", options: { httpOnly: true, path: "/" } }]),
  }),
}));
vi.mock("@/lib/supabase/verify", () => ({
  isLooking: () => false,
  whoIsSignedIn: async (client: { renew: () => void }) => {
    client.renew();
    return renewed.user;
  },
}));
vi.mock("@/lib/people/list", () => ({ mayUseApp: async () => renewed.allowed, askToBeLetIn: async () => {} }));
vi.mock("@/lib/problems/report", () => ({ report: vi.fn() }));
vi.mock("@/lib/supabase/vouch", () => ({ VERIFIED_USER_HEADER: "x-verified", vouchFor: () => "sealed" }));

const { updateSession } = await import("./middleware");
const visit = (path: string, headers = {}) => updateSession(new NextRequest(`https://app.test${path}`, { headers }));

beforeEach(() => Object.assign(renewed, { on: false, user: { id: "u", email: "ada@example.com" }, allowed: true }));

it("lets nothing in between keep an answer that holds someone's session", async () => {
  renewed.on = true;
  for (const path of ["/login", "/guide", "/forgot-password", "/", "/home", "/api/sidebar"]) {
    const res = await visit(path);
    expect(res.headers.get("set-cookie"), path).toContain("sb-auth-token=new");
    expect(res.headers.get("cache-control"), path).toBe("private, no-store");
  }
  renewed.allowed = false;
  const res = await visit("/home");
  expect([res.status, res.headers.get("cache-control")]).toEqual([307, "private, no-store"]);
});

it("leaves the pages that are the same for everybody as they were", async () => {
  for (const path of ["/login", "/guide"]) expect((await visit(path)).headers.get("cache-control"), path).toBeNull();
});

it("keeps every answer about a person's things out of shared caches", async () => {
  expect((await visit("/api/export/flashcards")).headers.get("cache-control")).toBe("private, no-store");
  // These say "private" themselves, and let the person's own browser keep a copy.
  for (const path of ["/api/sidebar", "/api/feedback/f1/picture"]) expect((await visit(path)).headers.get("cache-control"), path).toBeNull();
  renewed.user = null;
  const out = await visit("/api/export/flashcards");
  expect([out.status, out.headers.get("cache-control")]).toEqual([401, "private, no-store"]);
});
