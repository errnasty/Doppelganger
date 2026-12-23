import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isLooking, whoIsSignedIn } from "./verify";

const claims = { sub: "me", email: "me@example.com", role: "authenticated", user_metadata: { name: "Me" } };
function client(answer: unknown, user: unknown = { id: "from-server" }) {
  const getClaims = vi.fn(async () => {
    if (answer instanceof Error) throw answer;
    return answer;
  });
  const getUser = vi.fn(async () => ({ data: { user } }));
  return { supabase: { auth: { getClaims, getUser } } as unknown as SupabaseClient, getClaims, getUser };
}

describe("who is signed in", () => {
  it("is read from a checked token when only looking", async () => {
    const c = client({ data: { claims }, error: null });
    expect(await whoIsSignedIn(c.supabase, { looking: true })).toMatchObject({ id: "me", email: "me@example.com", user_metadata: { name: "Me" } });
    expect(c.getUser).not.toHaveBeenCalled();
  });

  it("is asked of the server before anything changes", async () => {
    const c = client({ data: { claims }, error: null });
    expect(await whoIsSignedIn(c.supabase, { looking: false })).toEqual({ id: "from-server" });
    expect(c.getClaims).not.toHaveBeenCalled();
  });

  it.each([
    ["a token that fails the check", { data: null, error: new Error("Invalid JWT signature") }],
    ["keys that can't be fetched", new Error("fetch failed")],
    ["a token that isn't a person's", { data: { claims: { ...claims, role: "anon" } }, error: null }],
  ])("is left to the server for %s", async (_, answer) => {
    const c = client(answer, null);
    expect(await whoIsSignedIn(c.supabase, { looking: true })).toBeNull();
    expect(c.getUser).toHaveBeenCalledOnce();
  });

  it("knows looking from changing", () => {
    expect(isLooking(new Request("http://x/home"))).toBe(true);
    expect(isLooking(new Request("http://x/home", { method: "POST" }))).toBe(false);
    expect(isLooking(new Request("http://x/home", { headers: { "next-action": "abc" } }))).toBe(false);
  });
});
