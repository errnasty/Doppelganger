import { wrapLanguageModel, type LanguageModelV1 } from "ai";

/**
 * `model`, with `standIn` answering whenever it refuses. A retired model, an
 * empty balance or a bad key fails the call before any text arrives, so the
 * stand-in can take the same request from the start. A failure halfway through
 * an answer is not rescued: part of it is already on the screen.
 */
export function withRescue(
  model: LanguageModelV1,
  standIn: LanguageModelV1,
  onRescue: (err: unknown) => void,
): LanguageModelV1 {
  const orRescue = async <T>(ask: () => PromiseLike<T>, askStandIn: () => PromiseLike<T>, stopped?: AbortSignal) => {
    try {
      return await ask();
    } catch (err) {
      if (stopped?.aborted) throw err;
      try {
        const answer = await askStandIn();
        onRescue(err);
        return answer;
      } catch (second) {
        console.warn("the stand-in model failed too:", second instanceof Error ? second.message : second);
        // The first refusal is the one to fix.
        throw err;
      }
    }
  };
  return wrapLanguageModel({
    model,
    middleware: {
      middlewareVersion: "v1",
      wrapGenerate: ({ doGenerate, params }) =>
        orRescue(doGenerate, () => standIn.doGenerate(params), params.abortSignal),
      wrapStream: ({ doStream, params }) =>
        orRescue(doStream, () => standIn.doStream(params), params.abortSignal),
    },
  });
}
