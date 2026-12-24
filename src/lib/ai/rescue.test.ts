import { generateText, simulateReadableStream, streamText } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it, vi } from "vitest";
import type { AiModel } from "./provider";
import { withRescue } from "./rescue";
import { textOrThrow, tokensUsed } from "./text-stream";

const refusal = Object.assign(new Error("Insufficient credits"), { statusCode: 402 });
const usage = {
  inputTokens: { total: 3, noCache: 3, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 4, text: 4, reasoning: 0 },
};
const finishReason = { unified: "stop" as const, raw: "stop" };

const says = (text: string) =>
  new MockLanguageModelV4({
    doGenerate: async () => ({ content: [{ type: "text" as const, text }], finishReason, usage, warnings: [] }),
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: "stream-start" as const, warnings: [] },
          { type: "text-start" as const, id: "1" },
          { type: "text-delta" as const, id: "1", delta: text },
          { type: "text-end" as const, id: "1" },
          { type: "finish" as const, finishReason, usage },
        ],
      }),
    }),
  });
const refuses = (err: unknown = refusal) =>
  new MockLanguageModelV4({
    doGenerate: async () => {
      throw err;
    },
    doStream: async () => {
      throw err;
    },
  });

const streamed = async (model: AiModel) => {
  let out = "";
  for await (const text of textOrThrow(streamText({ model, prompt: "?" }))) out += text;
  return out;
};

describe("a model that refuses", () => {
  it("is stood in for, streamed or not, and the refusal is passed on", async () => {
    const told = vi.fn();
    const model = withRescue(refuses(), says("Hello from the stand-in"), told);
    expect(await streamed(model)).toBe("Hello from the stand-in");
    expect((await generateText({ model, prompt: "?" })).text).toBe("Hello from the stand-in");
    expect(told.mock.calls).toEqual([[refusal], [refusal]]);
  });

  it("is left alone when it answers", async () => {
    const told = vi.fn();
    expect(await streamed(withRescue(says("mine"), says("stand-in"), told))).toBe("mine");
    expect(told).not.toHaveBeenCalled();
  });

  it("gives its own reason when the stand-in fails too", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const model = withRescue(refuses(), refuses(new Error("bad key")), vi.fn());
    await expect(streamed(model)).rejects.toThrow("Insufficient credits");
  });
});

it("counts what an answer used, and says so when there was none", async () => {
  const answered = streamText({ model: says("hi"), prompt: "?" });
  expect(await tokensUsed(answered)).toEqual({ promptTokens: 3, completionTokens: 4, totalTokens: 7 });
  const refused = streamText({ model: refuses(), prompt: "?", onError: () => {} });
  await expect(tokensUsed(refused)).rejects.toThrow();
});

it("textStream alone hides a refusal, which is why textOrThrow exists", async () => {
  let out = "";
  for await (const text of streamText({ model: refuses(), prompt: "?" }).textStream) out += text;
  expect(out).toBe("");
  await expect(streamed(refuses())).rejects.toThrow("Insufficient credits");
});
