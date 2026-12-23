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

// Null is a real account; anything else is somebody looking at sample data.
let sampleOf: string | null = null;
vi.mock("@/lib/auth", () => ({ requireUser: async () => ({ user: { id: "user" }, sampleOf }) }));
const askSample = vi.fn(async (_id: string, ask: { path: string }): Promise<unknown> => (ask.path === "/stats" ? { data: { ok: true } } : undefined));
vi.mock("@/lib/sample/vitals", () => ({ askSample: (id: string, ask: { path: string }) => askSample(id, ask) }));

import { vitals, vitalsAsService } from "./client";
import { forgetVitals } from "./memory";

const schema = z.object({ ok: z.boolean() });
const reply = (status: number, body: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status }));

beforeEach(() => {
  forgetVitals("user");
  sampleOf = null;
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
  it("never asks the server for someone looking at sample data", async () => {
    sampleOf = "their-own-id";
    const fetch = reply(200, { ok: false });
    vi.stubGlobal("fetch", fetch);
    expect(await vitals("/stats", { schema })).toEqual({ ok: true });
    await expect(vitals("/garmin/connect", { schema })).rejects.toThrow("Use my own data");
    expect(fetch).not.toHaveBeenCalled();
  });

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

  it("waits for a server that is waking up, and sends each request once", async () => {
    vi.useFakeTimers();
    const refused = Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } });
    const slow = Object.assign(new TypeError("fetch failed"), {
      cause: Object.assign(new AggregateError([{ code: "ETIMEDOUT", syscall: "connect" }]), { code: "ETIMEDOUT" }),
    });
    const fetch = vi
      .fn(async () => new Response(JSON.stringify({ ok: true })))
      .mockRejectedValueOnce(slow)
      .mockRejectedValueOnce(refused);
    vi.stubGlobal("fetch", fetch);
    const answer = vitals("/x", { schema, method: "POST", body: {} });
    await vi.runAllTimersAsync();
    expect(await answer).toEqual({ ok: true });
    expect(fetch).toHaveBeenCalledTimes(3);

    // Nobody home at all: give up and say so.
    const none = vi.fn(async () => Promise.reject(refused));
    vi.stubGlobal("fetch", none);
    const failed = expect(vitals("/x", { schema })).rejects.toMatchObject({ problem: "unreachable" });
    await vi.runAllTimersAsync();
    await failed;
    expect(none.mock.calls.length).toBeGreaterThan(10);

    // Cut off after it was sent: it may have been acted on, so it isn't repeated.
    const cut = vi.fn(async () => Promise.reject(Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNRESET" } })));
    vi.stubGlobal("fetch", cut);
    await expect(vitals("/x", { schema })).rejects.toMatchObject({ problem: "unreachable" });
    expect(cut).toHaveBeenCalledOnce();
    vi.useRealTimers();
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
