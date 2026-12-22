import { beforeEach, expect, it, vi } from "vitest";

const exchange = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { exchangeCodeForSession: exchange } }),
}));

const { GET } = await import("./route");
// What the server sees behind Railway's proxy, whatever address the person used.
const visit = async (query: string) => {
  const res = await GET(new Request(`https://localhost:8080/auth/callback${query}`));
  return [res.status, res.headers.get("location")];
};

beforeEach(() => exchange.mockReset().mockResolvedValue({ error: null }));

it("goes on to the page asked for, on whatever address the person is on", async () => {
  expect(await visit("?code=abc&redirect=/reset-password")).toEqual([307, "/reset-password"]);
  expect(exchange).toHaveBeenCalledWith("abc");
});

it("never leaves the site", async () => {
  expect(await visit("?code=abc&redirect=//evil.com")).toEqual([307, "/"]);
  expect(await visit("?code=abc&redirect=https://evil.com")).toEqual([307, "/"]);
});

it("returns to the sign-in page when the link is missing, used or expired", async () => {
  expect(await visit("")).toEqual([307, "/login?error=auth_callback_failed"]);
  exchange.mockResolvedValue({ error: new Error("expired") });
  expect(await visit("?code=old")).toEqual([307, "/login?error=auth_callback_failed"]);
});
