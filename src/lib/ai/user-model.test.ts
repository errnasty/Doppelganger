import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CLAUDE_CHAT_MODEL, DEFAULT_CHAT_MODEL } from "./models";
import { answeringModel, userModelChoice } from "./user-model";

const signedIn = vi.hoisted(() => ({ email: "" }));
vi.mock("@/lib/auth", () => ({ getApiUser: async () => ({ user: { id: "someone", email: signedIn.email } }) }));
vi.mock("@/lib/settings/store", () => ({ getUserSettings: async () => ({ aiModel: "claude-opus-4-7" }) }));

beforeEach(() => {
  vi.stubEnv("ALLOWED_EMAILS", "owner@x.com,friend@x.com");
  vi.stubEnv("OPENROUTER_API_KEY", "k");
  vi.stubEnv("ANTHROPIC_API_KEY", "k");
});
afterEach(() => vi.unstubAllEnvs());

it("gives the owner the model they ask for, and everyone else the default", () => {
  expect(answeringModel("owner@x.com", "claude-opus-4-7").id).toBe("claude-opus-4-7");
  expect(answeringModel("owner@x.com", undefined).id).toBe(DEFAULT_CHAT_MODEL);
  // A browser can send anything.
  for (const email of ["friend@x.com", null, undefined]) expect(answeringModel(email, "claude-opus-4-7").id).toBe(DEFAULT_CHAT_MODEL);
});

it("lets Claude answer where the default has no key", () => {
  vi.stubEnv("OPENROUTER_API_KEY", "");
  expect(answeringModel("friend@x.com", undefined).id).toBe(CLAUDE_CHAT_MODEL);
});

it("ignores a model saved for anyone but the owner", async () => {
  signedIn.email = "friend@x.com";
  expect(await userModelChoice()).toBeNull();
  signedIn.email = "owner@x.com";
  expect((await userModelChoice())?.id).toBe("claude-opus-4-7");
});
