import { describe } from "@/lib/problems/describe";
import { wrapLanguageModel } from "ai";
import type { AiModel } from "./provider";

/**
 * `model`, with `standIn` answering whenever it refuses. A retired model, an
 * empty balance or a bad key fails the call before any text arrives, so the
 * stand-in can take the same request from the start. A failure halfway through
 * an answer is not rescued: part of it is already on the screen.
 */
export function withRescue(
  model: AiModel,
  standIn: AiModel,
  onRescue: (err: unknown) => void,
): AiModel {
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
        console.warn("the stand-in model failed too:", describe(second).detail);
        // The first refusal is the one to fix.
        throw err;
      }
    }
  };
  return wrapLanguageModel({
    model,
    middleware: {
      wrapGenerate: ({ doGenerate, params }) =>
        orRescue(doGenerate, () => standIn.doGenerate(params), params.abortSignal),
      wrapStream: ({ doStream, params }) =>
        orRescue(doStream, () => standIn.doStream(params), params.abortSignal),
    },
  });
}
