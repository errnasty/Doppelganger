import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { updateUserSettingsAction } from "./actions";

const signedIn = vi.hoisted(() => ({ email: "" }));
const saved = vi.hoisted(() => [] as unknown[]);
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/auth", () => ({ requireUser: async () => ({ user: { id: "someone", email: signedIn.email } }) }));
vi.mock("@/lib/db", () => ({
  db: { insert: () => ({ values: (row: { settings: unknown }) => ({ onConflictDoUpdate: async () => void saved.push(row.settings) }) }) },
}));

beforeEach(() => {
  vi.stubEnv("ALLOWED_EMAILS", "owner@x.com,friend@x.com");
  saved.length = 0;
});
afterEach(() => vi.unstubAllEnvs());

it("saves the AI model for the owner only", async () => {
  signedIn.email = "friend@x.com";
  await expect(updateUserSettingsAction({ aiModel: "claude-opus-4-7" })).rejects.toThrow("Only the owner");
  await expect(updateUserSettingsAction({ aiModel: null, quizCount: 5 })).rejects.toThrow("Only the owner");
  expect(saved).toEqual([]);
  await updateUserSettingsAction({ quizCount: 5 });
  signedIn.email = "owner@x.com";
  await updateUserSettingsAction({ aiModel: "claude-opus-4-7" });
  expect(saved).toEqual([{ quizCount: 5 }, { aiModel: "claude-opus-4-7" }]);
});

it("keeps only the settings a browser may change, at a sensible size", async () => {
  signedIn.email = "owner@x.com";
  const save = (patch: object) => updateUserSettingsAction(patch as Parameters<typeof updateUserSettingsAction>[0]);
  // Each has its own way in, which checks it.
  await expect(save({ preferences: { any: "thing" } })).rejects.toThrow();
  await expect(save({ start: {} })).rejects.toThrow();
  await expect(save({ made: "up" })).rejects.toThrow();
  await expect(save({ briefInstructions: "x".repeat(10_001) })).rejects.toThrow();
  await expect(save({ interests: ["x".repeat(500)] })).rejects.toThrow();
  await expect(save({ quizCount: "5" })).rejects.toThrow();
  expect(saved).toEqual([]);
  await save({ interests: ["Tides"], briefLevel: "deep", wipLimits: { inbox: 5 } });
  expect(saved).toEqual([{ interests: ["Tides"], briefLevel: "deep", wipLimits: { inbox: 5 } }]);
});
