import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("server-only", () => ({}));
let token: string | null = "user-token";
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      getSession: async () => ({ data: { session: token ? { access_token: token } : null } }),
    },
  }),
}));

import { vitals, vitalsAsService } from "./client";

const schema = z.object({ ok: z.boolean() });
const reply = (status: number, body: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status }));

beforeEach(() => {
  token = "user-token";
  vi.stubEnv("VITALS_API_URL", "https://vitals.test");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("vitals client", () => {
  it("sends the signed-in user's own token", async () => {
    const fetch = reply(200, { ok: true });
    vi.stubGlobal("fetch", fetch);
    expect(await vitals("/stats", { schema })).toEqual({ ok: true });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://vitals.test/stats");
    expect(init.headers).toMatchObject({ Authorization: "Bearer user-token" });
  });

  it("asks nothing without a session or an address", async () => {
    const fetch = reply(200, {});
    vi.stubGlobal("fetch", fetch);
    token = null;
    await expect(vitals("/stats", { schema })).rejects.toMatchObject({ problem: "refused" });
    token = "t";
    vi.stubEnv("VITALS_API_URL", "");
    await expect(vitals("/stats", { schema })).rejects.toMatchObject({ problem: "unconfigured" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("tells a refusal, a bad request, an outage and a surprise apart", async () => {
    for (const [status, body, problem] of [
      [401, { detail: "wrong password" }, "refused"],
      [422, { detail: [{ msg: "x" }] }, "rejected"],
      [503, "down", "unreachable"],
      [200, { ok: "maybe" }, "unreachable"],
    ] as const) {
      vi.stubGlobal("fetch", reply(status, body));
      await expect(vitals("/x", { schema })).rejects.toMatchObject({ problem });
    }
  });

  it("uses the service key, never a user token, for scheduled reads", async () => {
    vi.stubEnv("VITALS_SERVICE_KEY", "service");
    const fetch = reply(200, { ok: true });
    vi.stubGlobal("fetch", fetch);
    await vitalsAsService("abc", "/stats", schema);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://vitals.test/internal/users/abc/stats");
    expect(init.headers).toEqual({ "X-Service-Key": "service" });
  });
});
