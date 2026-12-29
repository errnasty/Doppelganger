import { generateObject, generateText } from "ai";
import { afterEach, expect, it, vi } from "vitest";
import { z } from "zod";
import { DEFAULT_CHAT_MODEL } from "./models";
import { openrouterClient } from "./provider";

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
  // Nobody charges more than the model's maker does.
  expect(sent[0]).toMatchObject({ provider: { max_price: { prompt: 0.15, completion: 0.6 } } });
  expect(sent[2]).not.toHaveProperty("provider");
});

it("asks for a shape without being strict about it, from a host that keeps to shapes", async () => {
  const sent = listen('{"tag":"run"}');
  const schema = z.object({ tag: z.string(), why: z.string().optional() });
  const { object } = await generateObject({ model: openrouterClient()(DEFAULT_CHAT_MODEL), schema, prompt: "hi" });
  expect(object).toEqual({ tag: "run" });
  expect(sent[0]).toMatchObject({
    response_format: { type: "json_schema", json_schema: { strict: false } },
    provider: { require_parameters: true, max_price: { prompt: 0.15 } },
  });
});
