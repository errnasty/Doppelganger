import { generateObject, generateText } from "ai";
import { afterEach, expect, it, vi } from "vitest";
import { z } from "zod";
import { DEFAULT_CHAT_MODEL, thinkingOptions } from "./models";
import { openrouterClient, openrouterReasoningClient } from "./provider";

afterEach(() => vi.unstubAllGlobals());

/** What OpenRouter is sent. */
function listen(content = "ok") {
  const sent: Record<string, unknown>[] = [];
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    sent.push(JSON.parse(String(init.body)));
    const choices = [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }];
    return new Response(JSON.stringify({ id: "1", created: 1, model: "m", choices, usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }), {
      headers: { "Content-Type": "application/json" },
    });
  });
  return sent;
}

it("asks for no hidden thinking, and for a host that lets a long answer finish", async () => {
  const sent = listen();
  await generateText({ model: openrouterClient()(DEFAULT_CHAT_MODEL), prompt: "hi" });
  expect(sent[0]).toMatchObject({ model: DEFAULT_CHAT_MODEL, max_tokens: 16_000, reasoning: { enabled: false } });
  // A caller's own limit stands.
  await generateText({ model: openrouterClient()(DEFAULT_CHAT_MODEL), prompt: "hi", maxOutputTokens: 300 });
  expect(sent[1]).toMatchObject({ max_tokens: 300 });
  // It may pick a model that can't answer without thinking.
  await generateText({ model: openrouterClient()("openrouter/auto"), prompt: "hi" });
  expect(sent[2]).not.toHaveProperty("reasoning");
});

it("asks for a shape without being strict about it, from a host that keeps to shapes", async () => {
  const sent = listen('{"tag":"run"}');
  const schema = z.object({ tag: z.string(), why: z.string().optional() });
  const { object } = await generateObject({ model: openrouterClient()(DEFAULT_CHAT_MODEL), schema, prompt: "hi" });
  expect(object).toEqual({ tag: "run" });
  expect(sent[0]).toMatchObject({
    response_format: { type: "json_schema", json_schema: { strict: false } },
    provider: { require_parameters: true },
  });
});

it("thinks when asked to, as hard as the model knows how", async () => {
  const sent = listen();
  const providerOptions = thinkingOptions("openrouter", DEFAULT_CHAT_MODEL);
  await generateText({ model: openrouterReasoningClient()(DEFAULT_CHAT_MODEL), prompt: "hi", providerOptions });
  expect(sent[0]).toMatchObject({ max_tokens: 16_000, reasoning: { effort: "high" } });
});

it("lets newer Claude models decide how long to think, which is all they accept", () => {
  expect(thinkingOptions("anthropic", "claude-opus-4-7")).toMatchObject({ anthropic: { thinking: { type: "adaptive" } } });
  expect(thinkingOptions("anthropic", "claude-haiku-4-5-20251001")).toMatchObject({ anthropic: { thinking: { type: "enabled" } } });
});
