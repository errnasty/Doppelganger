import type { LanguageModelV1 } from "ai";
import { anthropicRescueModel, openrouterClient, openrouterKey } from "./provider";
import { userFastModel } from "./user-model";

/**
 * The small jobs: tags, folders, checking a brief. They run on the person's own
 * fast model, which costs next to nothing. OPENROUTER_LITE_MODELS (names with
 * commas between them) puts others in front, such as free ones. None is there by
 * default: they come and go without notice, every job waits for the refusal
 * first, and some keep what they're sent.
 */
function extraModels(): LanguageModelV1[] {
  if (!openrouterKey()) return [];
  const names = (process.env.OPENROUTER_LITE_MODELS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return names.map((name) => openrouterClient()(name));
}

/**
 * Run `fn` against the lite chain, falling through on any error.
 *
 * Order: the extra models, then the fast model, then — if the fast
 * model also fails and it was not Anthropic's — Anthropic. That last hop is
 * what stops a stale model slug from silently disabling a feature: without it
 * the whole chain lives on one provider, so one retired route means no tags,
 * no folder routing and no skill classification, with no error anywhere the
 * user can see. Only the final failure propagates, and every caller already
 * treats that as "no result" rather than an error.
 */
export async function withLiteModel<T>(fn: (model: LanguageModelV1) => Promise<T>): Promise<T> {
  for (const model of extraModels()) {
    try {
      return await fn(model);
    } catch (err) {
      console.warn(
        "lite model failed, falling through:",
        err instanceof Error ? err.message : err,
      );
    }
  }

  try {
    return await fn(await userFastModel());
  } catch (err) {
    const rescue = anthropicRescueModel();
    if (!rescue) throw err;
    console.warn(
      "fast model failed, rescuing with Anthropic:",
      err instanceof Error ? err.message : err,
    );
    return fn(rescue);
  }
}
