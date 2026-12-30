import { beforeEach, expect, it, vi } from "vitest";
import { sendResetAction, setPasswordAction, signInAction, signUpAction } from "./actions";

const asked = vi.hoisted(() => ({ ip: "", answer: {} as object, calls: [] as unknown[][] }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-real-ip": asked.ip, origin: "https://app.test" }) }));
vi.mock("@/lib/problems/report", () => ({ report: () => {} }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: new Proxy({}, { get: (_, name) => async (...args: unknown[]) => (asked.calls.push([name, ...args]), asked.answer) }),
  }),
}));

const ADA = { email: " ada@example.com ", password: "correct horse" };
const wrong = { data: {}, error: { status: 400, message: "Invalid login credentials" } };
let visitor = 0;
beforeEach(() => {
  asked.ip = `10.0.0.${(visitor += 1)}`;
  asked.calls.length = 0;
  asked.answer = { data: { user: { id: "ada" }, session: {} }, error: null };
});

it("signs in, and never sends the session to the page", async () => {
  expect(await signInAction(ADA)).toEqual({ ok: true, data: "ada" });
  expect(asked.calls).toEqual([["signInWithPassword", { email: "ada@example.com", password: "correct horse" }]]);
  expect(await signUpAction(ADA)).toEqual({ ok: true, data: "ada" });
  asked.answer = { data: { user: { id: "ada" }, session: null }, error: null };
  expect(await signUpAction(ADA)).toEqual({ ok: true, data: null });
});

it("counts wrong passwords only, and only against whoever is typing them", async () => {
  for (let i = 0; i < 30; i++) expect((await signInAction(ADA)).ok).toBe(true);
  asked.answer = wrong;
  for (let i = 0; i < 20; i++) expect(await signInAction(ADA)).toEqual({ ok: false, error: "Invalid login credentials" });
  asked.calls.length = 0;
  expect(await signInAction(ADA)).toMatchObject({ ok: false, error: expect.stringContaining("Too many tries") });
  expect(asked.calls).toEqual([]);
  asked.ip = "10.9.9.9";
  asked.answer = { data: { user: { id: "ada" } }, error: null };
  expect((await signInAction(ADA)).ok).toBe(true);
});

it("checks what it's given before asking anyone", async () => {
  const bad = [{ email: "ada", password: "x" }, { email: "", password: "x" }, { email: { $ne: "" }, password: "x" }, { email: "a@b.co", password: "x".repeat(1001) }, null];
  for (const input of bad) {
    expect((await signInAction(input as typeof ADA)).ok).toBe(false);
    expect((await signUpAction(input as typeof ADA)).ok).toBe(false);
  }
  expect((await signUpAction({ ...ADA, password: "short" })).ok).toBe(false);
  expect((await setPasswordAction("short")).ok).toBe(false);
  expect((await sendResetAction("nobody")).ok).toBe(false);
  expect(asked.calls).toEqual([]);
});

it("sends reset links back to the address asked from, a limited number of times", async () => {
  asked.answer = { error: null };
  for (let i = 0; i < 20; i++) expect((await sendResetAction(ADA.email)).ok).toBe(true);
  expect(asked.calls[0]).toEqual(["resetPasswordForEmail", "ada@example.com", { redirectTo: "https://app.test/auth/callback?redirect=/reset-password" }]);
  expect((await sendResetAction(ADA.email)).ok).toBe(false);
});

it("says the service is down in plain words, not its own", async () => {
  asked.answer = { data: {}, error: { status: 503, message: "upstream connect error 10.1.2.3" } };
  expect(await signInAction(ADA)).toMatchObject({ ok: false, error: expect.not.stringContaining("10.1.2.3") });
});
