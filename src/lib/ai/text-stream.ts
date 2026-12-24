import type { LanguageModelUsage } from "ai";

/**
 * The text of a `streamText` result, throwing when the model refused.
 *
 * `textStream` doesn't: a rejected key, an empty balance or a retired model ends
 * it early and in silence, which reads as a model with nothing to say. The
 * reason is only in `stream`.
 */
export async function* textOrThrow(result: { stream: AsyncIterable<{ type: string }> }): AsyncGenerator<string> {
  for await (const part of result.stream) {
    if (part.type === "text-delta") yield (part as unknown as { text: string }).text;
    else if (part.type === "error") throw (part as unknown as { error: unknown }).error;
  }
}

export type TokensUsed = { promptTokens: number; completionTokens: number; totalTokens: number };

/** What a finished answer used, in the form the app stores and shows. Rejects when there was no answer. */
export async function tokensUsed(result: { usage: PromiseLike<LanguageModelUsage> }): Promise<TokensUsed> {
  const { inputTokens = 0, outputTokens = 0, totalTokens = inputTokens + outputTokens } = await result.usage;
  return { promptTokens: inputTokens, completionTokens: outputTokens, totalTokens };
}
