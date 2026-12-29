import { anthropic } from "@ai-sdk/anthropic";
import { createOpenAI, openai } from "@ai-sdk/openai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import type { wrapLanguageModel } from "ai";
import { DEFAULT_CHAT_MODEL, FAST_CLAUDE_MODEL } from "./models";
import { billed } from "./spend";

/** A model that can be asked something. */
export type AiModel = ReturnType<typeof wrapLanguageModel>;

/**
 * Single switch for which provider backs the app's internal AI calls
 * (tagging, flashcards, takeaways, study plans, …).
 *
 * - `OPENROUTER_API_KEY` set → OpenRouter (one key, any model, usually
 *   cheaper). Override models with `OPENROUTER_FAST_MODEL` /
 *   `OPENROUTER_SMART_MODEL` (any slug from openrouter.ai/models).
 * - Otherwise → Anthropic direct via `ANTHROPIC_API_KEY` (existing behavior).
 * - Force a provider with `AI_PROVIDER=anthropic|openrouter`.
 *
 * The Ask tab's user-facing model picker resolves separately (models.ts +
 * api/ask); this module covers the background/feature calls that previously
 * hard-coded `anthropic(HAIKU)`.
 */

const ANTHROPIC_FAST = FAST_CLAUDE_MODEL;
const ANTHROPIC_SMART = "claude-sonnet-4-6";
// Work done in the background uses the same model as everything else, unless
// OPENROUTER_FAST_MODEL / OPENROUTER_SMART_MODEL say otherwise.
const OPENROUTER_FAST_DEFAULT = DEFAULT_CHAT_MODEL;
const OPENROUTER_SMART_DEFAULT = DEFAULT_CHAT_MODEL;

export function openrouterKey(): string | undefined {
  return process.env.OPENROUTER_API_KEY;
}

/**
 * The Anthropic fast model, offered as a rescue when the *active* provider's
 * model turns out to be unusable.
 *
 * Model slugs go stale. An OpenRouter route can be retired without notice, and
 * because setting OPENROUTER_API_KEY makes OpenRouter the provider for every
 * tier, one dead slug takes down every background feature at once — tagging,
 * distilling, flashcards — while a perfectly good Anthropic key sits unused.
 * That is a configuration problem the code should survive, not one it should
 * be taken down by.
 *
 * Null when there is nothing to rescue with, or when Anthropic is already the
 * active provider and has therefore just failed on its own account.
 */
export function anthropicRescueModel(): AiModel | null {
  return activeProvider() === "anthropic" ? null : claudeStandIn();
}

/** Claude, to answer when a model someone picked refuses. Null without a key. */
export function claudeStandIn(): AiModel | null {
  return process.env.ANTHROPIC_API_KEY ? anthropic(ANTHROPIC_FAST) : null;
}

export function activeProvider(): "openrouter" | "anthropic" {
  const forced = process.env.AI_PROVIDER;
  if (forced === "anthropic") return "anthropic";
  if (forced === "openrouter") return "openrouter";
  return openrouterKey() ? "openrouter" : "anthropic";
}

/** True when SOME provider key is configured — replaces the scattered
 *  `if (!process.env.ANTHROPIC_API_KEY) return …` fail-soft checks. */
export function aiAvailable(): boolean {
  return activeProvider() === "openrouter"
    ? !!openrouterKey()
    : !!process.env.ANTHROPIC_API_KEY;
}

/**
 * Room for a long answer. OpenRouter sends a request that names a limit only to
 * hosts that allow one that long. Without a limit, some stop at 4,096 tokens in
 * the middle of a sentence.
 */
const ROOM = 16_000;

/**
 * About fifty hosts sell the default model, some for forty times what others
 * ask, and OpenRouter picks by quality when there are tools. None may charge more than
 * the model's own maker, in US dollars for a million tokens in and out.
 */
const MOST_TO_PAY = { prompt: 0.15, completion: 0.6 };

/** Adds to each request what the clients below have no setting for. */
const sendWith =
  (quiet: boolean): typeof fetch =>
  async (input, init) => {
    const body = JSON.parse(String(init?.body));
    // "Auto" may land on a model that refuses to answer without thinking.
    const more: Record<string, unknown> = quiet && body.model !== "openrouter/auto" ? { reasoning: { enabled: false } } : {};
    const provider: Record<string, unknown> = body.model === DEFAULT_CHAT_MODEL ? { max_price: MOST_TO_PAY } : {};
    if (body.response_format?.json_schema) {
      // Strict hosts refuse a shape with an optional field in it, and ours have some.
      body.response_format.json_schema.strict = false;
      // A few of this model's hosts take the shape and ignore it.
      if (body.model === DEFAULT_CHAT_MODEL) provider.require_parameters = true;
    }
    if (Object.keys(provider).length) more.provider = provider;
    return billed(await fetch(input, { ...init, body: JSON.stringify({ max_tokens: ROOM, ...more, ...body }) }));
  };

// The OpenAI-compatible client is stateless given its config — building a
// fresh one on every fastModel()/smartModel() call (i.e. every AI generation)
// is needless allocation + connection-setup churn. Build it once per process
// and reuse. The API key comes from env at module load; if the operator
// rotates it at runtime, a process restart picks it up (same as the SDK's
// own behavior — the client reads the key lazily per request anyway).
let openrouterClientSingleton: ReturnType<typeof createOpenAI> | null = null;
/**
 * OpenRouter speaks the OpenAI wire protocol; one client, every model. It asks
 * for no thinking: this client drops what a model thought, so thinking would
 * only cost time and use up the room for the answer.
 */
export function openrouterClient(): (id: string) => AiModel {
  if (!openrouterClientSingleton) {
    openrouterClientSingleton = createOpenAI({
      baseURL: "https://openrouter.ai/api/v1",
      apiKey: openrouterKey() ?? "",
      headers: { "X-Title": "Doppelganger" },
      fetch: sendWith(true),
    });
  }
  return openrouterClientSingleton.chat;
}

/** OpenAI's own models, with its key. */
export function openaiModel(id: string): AiModel {
  return openai.chat(id);
}

let openrouterReasoningClientSingleton: ReturnType<typeof createOpenRouter> | null = null;
/**
 * OpenRouter via the dedicated `@openrouter/ai-sdk-provider` client (not the
 * OpenAI-compatible one above). It is the only client that can carry
 * OpenRouter's `reasoning` request field or parse the `delta.reasoning` chunks
 * it streams back — the OpenAI-compatible client silently drops both.
 *
 * Short, tightly-capped generations use it to turn reasoning off, so a thinking
 * model doesn't spend the whole output budget before writing a word (see
 * `quietReasoningOptions` in `models.ts`).
 */
export function openrouterReasoningClient() {
  if (!openrouterReasoningClientSingleton) {
    openrouterReasoningClientSingleton = createOpenRouter({
      apiKey: openrouterKey() ?? "",
      headers: { "X-Title": "Doppelganger" },
      fetch: sendWith(false),
    });
  }
  return openrouterReasoningClientSingleton;
}

/** Model id behind `fastModel()` — for callers that must reason about the
 *  model itself (token budgets, provenance) and not just call it. */
export function fastModelId(): string {
  return activeProvider() === "openrouter"
    ? (process.env.OPENROUTER_FAST_MODEL ?? OPENROUTER_FAST_DEFAULT)
    : ANTHROPIC_FAST;
}

/** Model id behind `smartModel()`. See `fastModelId`. */
export function smartModelId(): string {
  return activeProvider() === "openrouter"
    ? (process.env.OPENROUTER_SMART_MODEL ?? OPENROUTER_SMART_DEFAULT)
    : ANTHROPIC_SMART;
}

/** Cheap/fast model for high-volume background work (tagging, cards, distill). */
export function fastModel(): AiModel {
  if (activeProvider() === "openrouter") return openrouterClient()(fastModelId());
  return anthropic(fastModelId());
}

/** Stronger model for long-form synthesis (study plans, curricula). */
export function smartModel(): AiModel {
  if (activeProvider() === "openrouter") return openrouterClient()(smartModelId());
  return anthropic(smartModelId());
}
