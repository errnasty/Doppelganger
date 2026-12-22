import { streamText, generateText, type LanguageModelV1 } from "ai";
import { MockLanguageModelV1, simulateReadableStream } from "ai/test";
import { describe, expect, it, vi } from "vitest";
import { withRescue } from "./rescue";
import { textOrThrow } from "./text-stream";

const refusal = Object.assign(new Error("Insufficient credits"), { statusCode: 402 });
const raw = { rawPrompt: null, rawSettings: {} };
const usage = { promptTokens: 1, completionTokens: 1 };

const says = (text: string) =>
  new MockLanguageModelV1({
    doGenerate: async () => ({ rawCall: raw, finishReason: "stop", usage, text }),
    doStream: async () => ({
      rawCall: raw,
      stream: simulateReadableStream({
        chunks: [
          { type: "text-delta" as const, textDelta: text },
          { type: "finish" as const, finishReason: "stop" as const, usage },
        ],
      }),
    }),
  });
const refuses = (err: unknown = refusal) =>
  new MockLanguageModelV1({
    doGenerate: async () => {
      throw err;
    },
    doStream: async () => {
      throw err;
    },
  });

const streamed = async (model: LanguageModelV1) => {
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

it("textStream alone hides a refusal, which is why textOrThrow exists", async () => {
  let out = "";
  for await (const text of streamText({ model: refuses(), prompt: "?" }).textStream) out += text;
  expect(out).toBe("");
  await expect(streamed(refuses())).rejects.toThrow("Insufficient credits");
});
