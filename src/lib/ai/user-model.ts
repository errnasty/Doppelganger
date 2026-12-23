import { anthropic } from "@ai-sdk/anthropic";
import { openai } from "@ai-sdk/openai";
import type { LanguageModelV1 } from "ai";
import { isOwner } from "@/lib/allowed-emails";
import { CHAT_MODELS, CLAUDE_CHAT_MODEL, DEFAULT_CHAT_MODEL, getChatModel, type ChatModel, type ChatProvider } from "./models";
import { withRescue } from "./rescue";
import { withUsageMetering } from "./usage-middleware";
import {
  activeProvider,
  claudeStandIn,
  fastModel,
  fastModelId,
  smartModel,
  smartModelId,
  openrouterClient,
  openrouterKey,
  openrouterReasoningClient,
} from "./provider";

/**
 * What answers a question someone asks. Only the owner gets the model they
 * asked for. For anyone else `asked` counts for nothing, whatever their browser
 * sent. The default needs a key for OpenRouter; without one, Claude answers.
 */
export function answeringModel(email: string | null | undefined, asked: string | undefined): ChatModel {
  const model = getChatModel(isOwner(email) ? asked : undefined);
  return model.id === DEFAULT_CHAT_MODEL && !openrouterKey() ? getChatModel(CLAUDE_CHAT_MODEL) : model;
}

/**
 * Resolves the model the owner chose (Settings → AI model) so it applies to
 * EVERY generation call in the app, not just the Ask surfaces. Null for
 * everyone else, who get the default. Fail-soft by design: outside a request (cron), with no valid
 * choice, or when the chosen provider's key isn't configured, callers get the
 * env-driven fast/smart defaults — a settings read must never break an AI
 * feature. Both auth and settings reads are React-cache()d, so the extra
 * lookups cost one query per request at most.
 */
export async function userModelChoice(): Promise<ChatModel | null> {
  try {
    // Lazy imports keep auth/db out of this module's load graph: the AI libs
    // that call this are unit-tested without a database, and the db module
    // throws at load when DATABASE_URL is unset — the catch below turns that
    // into "no choice, use defaults".
    const [{ getApiUser }, { getUserSettings }] = await Promise.all([
      import("@/lib/auth"),
      import("@/lib/settings/store"),
    ]);
    const { user } = await getApiUser();
    if (!user || !isOwner(user.email)) return null;
    const s = await getUserSettings(user.id);
    if (!s.aiModel) return null;
    const m = CHAT_MODELS.find((x) => x.id === s.aiModel);
    if (!m) return null;
    if (m.provider === "openrouter" && !openrouterKey()) return null;
    if (m.provider === "anthropic" && !process.env.ANTHROPIC_API_KEY) return null;
    if (m.provider === "openai" && !process.env.OPENAI_API_KEY) return null;
    return m;
  } catch {
    return null; // no request context (cron/jobs) or a transient read failure
  }
}

function instantiate(m: ChatModel): LanguageModelV1 {
  if (m.provider === "openrouter") return openrouterClient()(m.id);
  if (m.provider === "openai") return openai(m.id);
  return anthropic(m.id);
}

export const labelOf = (id: string) => CHAT_MODELS.find((m) => m.id === id)?.label ?? id;

/**
 * Files why a model refused, under Settings → Problems, and returns what to tell
 * its owner. Lazy imports for the same reason as above.
 */
export async function reportRescue(id: string, err: unknown): Promise<string> {
  const [{ describe }, { report }, { getApiUser }] = await Promise.all([
    import("@/lib/problems/describe"),
    import("@/lib/problems/report"),
    import("@/lib/auth"),
  ]);
  const { user } = await getApiUser().catch(() => ({ user: null }));
  const message = `${labelOf(id)} didn't answer, so Claude did. ${describe(err).reason}`;
  return `${message} Reference ${report("AI model", err, { userId: user?.id, message })}.`;
}

/** `model`, with Claude standing in when it refuses and there is a key for Claude. */
function rescued(model: LanguageModelV1, id: string, provider: ChatProvider, tell?: (note: string) => void) {
  const standIn = provider === "anthropic" ? null : claudeStandIn();
  if (!standIn) return model;
  return withRescue(model, standIn, (err) => {
    reportRescue(id, err).then(tell, () => console.warn(`${id} refused, and saying so failed`));
  });
}

/**
 * The user's chosen model, else the env smart default.
 *
 * Metered. This resolver and `userFastModel` are what every AI feature outside
 * the Ask/brief routes generates through, and none of those callers recorded
 * token usage — so the daily budget only ever saw a fraction of real
 * consumption. Metering here covers all of them at once; see
 * `usage-middleware.ts` for why it belongs at this layer and why it only
 * reports rather than blocks.
 */
export async function userSmartModel(): Promise<LanguageModelV1> {
  const m = await userModelChoice();
  return withUsageMetering(
    m ? rescued(instantiate(m), m.id, m.provider) : rescued(smartModel(), smartModelId(), activeProvider()),
  );
}

/** A model instance plus the facts a caller needs to size a request for it. */
export type ResolvedModel = {
  model: LanguageModelV1;
  /** Claude, for when `model` answers with nothing. Null when `model` is Claude. */
  standIn: LanguageModelV1 | null;
  /** Concrete model id — an env default here may be any OpenRouter slug, so
   *  this is NOT necessarily one of `CHAT_MODELS`. */
  id: string;
  /** What to call it on screen. */
  label: string;
  provider: ChatProvider;
};

/**
 * The user's chosen model — or the env default — resolved together with its id
 * and provider, for callers that put a hard ceiling on output tokens.
 *
 * Such a caller can't just take a `LanguageModelV1`: whether the ceiling has to
 * cover a hidden reasoning pass, and how to ask for that pass to be skipped,
 * both depend on which model actually got picked (see the reasoning helpers in
 * `models.ts`). OpenRouter is instantiated through the reasoning-capable client
 * because it is the only one that can carry the "don't think" request field.
 *
 * `tell` is called with a sentence for the reader when Claude had to stand in.
 */
export async function resolveUserSmartModel(tell?: (note: string) => void): Promise<ResolvedModel> {
  const choice = await userModelChoice();
  // No stored choice (or its key isn't configured) means the env default,
  // resolved the same way so it gets the same treatment.
  const { id, provider } = choice ?? { id: smartModelId(), provider: activeProvider() };
  const model =
    provider === "openrouter" ? openrouterReasoningClient()(id) : choice ? instantiate(choice) : anthropic(id);
  return {
    model: rescued(model, id, provider, tell),
    standIn: provider === "anthropic" ? null : claudeStandIn(),
    id,
    label: labelOf(id),
    provider,
  };
}

/** The user's chosen model, else the env fast default. Metered — see
 *  `userSmartModel` above. */
export async function userFastModel(): Promise<LanguageModelV1> {
  const m = await userModelChoice();
  return withUsageMetering(
    m ? rescued(instantiate(m), m.id, m.provider) : rescued(fastModel(), fastModelId(), activeProvider()),
  );
}

/**
 * Model id for the Anthropic-native web_search paths (webAnswerOnce), which
 * can only run Anthropic models: the user's choice when it IS an Anthropic
 * model, else the default. Non-Anthropic choices simply keep the default for
 * these calls (their generation happens on the fallback paths instead).
 */
export async function anthropicWebModel(): Promise<string> {
  const m = await userModelChoice();
  return m?.provider === "anthropic" ? m.id : CLAUDE_CHAT_MODEL;
}
