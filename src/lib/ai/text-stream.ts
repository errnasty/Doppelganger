/**
 * The text of a `streamText` result, throwing when the model refused.
 *
 * `textStream` doesn't: a rejected key, an empty balance or a retired model ends
 * it early and in silence, which reads as a model with nothing to say. The
 * reason is only in `fullStream`.
 */
export async function* textOrThrow(
  result: { fullStream: AsyncIterable<{ type: string }> },
): AsyncGenerator<string> {
  for await (const part of result.fullStream) {
    if (part.type === "text-delta") yield (part as unknown as { textDelta: string }).textDelta;
    else if (part.type === "error") throw (part as unknown as { error: unknown }).error;
  }
}
