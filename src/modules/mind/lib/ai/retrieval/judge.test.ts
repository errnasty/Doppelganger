import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Passage } from "./passages";

const generateJson = vi.fn();
vi.mock("@/lib/ai/generate-json", () => ({ generateJson }));
vi.mock("@/lib/ai/provider", () => ({ aiAvailable: () => true }));
vi.mock("@/lib/ai/user-model", () => ({ userFastModel: async () => "model" }));
const { judge } = await import("./judge");

const p = (itemId: string, cosine: number | null = 0.4): Passage => ({ itemId, title: itemId, kind: "uploaded_document", text: `about ${itemId}`, at: 0, cosine });
const scored = (...scores: number[]) =>
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ data: scores.map((relevance_score, index) => ({ index, relevance_score })) })));
const ids = async (...args: Parameters<typeof judge>) => (await judge(...args)).map((x) => x.itemId);

beforeEach(() => {
  vi.stubEnv("VOYAGE_API_KEY", "key");
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  generateJson.mockReset();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("gives nothing when nothing fits, without asking a model", async () => {
  scored(0.1, 0.2);
  expect(await ids("How far did I run?", [p("IoT"), p("Linux")])).toEqual([]);
  expect(generateJson).not.toHaveBeenCalled();
});

it("asks about the unsure ones only", async () => {
  scored(0.85, 0.7, 0.55, 0.1);
  generateJson.mockResolvedValue({ keep: [] });
  expect(await ids("q", [p("sure"), p("sure too"), p("unsure"), p("no")])).toEqual(["sure", "sure too"]);
  const { prompt } = generateJson.mock.calls[0][0];
  expect(prompt).toContain("about unsure");
  expect(prompt).not.toContain("about sure too");
  expect(prompt).not.toContain("about no");
});

it("doesn't ask when there are enough sure ones", async () => {
  scored(0.9, 0.85, 0.75);
  expect(await ids("q", [p("a"), p("b"), p("c")], { enough: 2 })).toEqual(["a", "b", "c"]);
  scored(0.9, 0.85, 0.68);
  expect(await ids("q", [p("a"), p("b"), p("unsure")], { enough: 2 })).toEqual(["a", "b"]);
  expect(generateJson).not.toHaveBeenCalled();
});

it("keeps only the clearer ones when no model answers", async () => {
  scored(0.65, 0.5);
  generateJson.mockResolvedValue(null);
  expect(await ids("q", [p("clearer"), p("vague")])).toEqual(["clearer"]);
});

it("asks about everything when the reranker can't be reached, and is strict when nobody can", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
  generateJson.mockResolvedValueOnce({ keep: [1] });
  expect(await ids("q", [p("a"), p("b")])).toEqual(["b"]);
  generateJson.mockResolvedValueOnce(null);
  expect(await ids("q", [p("near", 0.6), p("far", 0.3), p("unread", null)])).toEqual(["near"]);
});

it("never logs what was asked or found", async () => {
  scored(0.9);
  await judge("a private question", [p("a private title")]);
  expect(JSON.stringify(vi.mocked(console.info).mock.calls)).not.toMatch(/private/);
});
