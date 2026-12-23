// Asks each AI provider for one word and prints what it says, for when the app
// only knows that a model refused. Costs a fraction of a cent. Prints no keys.
//   node scripts/check-ai.mjs [openrouter model …]
const env = process.env;
const models = process.argv.slice(2);
const openrouter = models.length ? models : [env.OPENROUTER_SMART_MODEL ?? "deepseek/deepseek-v4.1-flash-1214"];
const chat = (model) => ({ model, max_tokens: 64, messages: [{ role: "user", content: "Say ok." }] });

const checks = [
  ...["claude-sonnet-4-6", "claude-haiku-4-5-20251001"].map((model) => ({
    name: `anthropic ${model}`,
    key: env.ANTHROPIC_API_KEY,
    url: "https://api.anthropic.com/v1/messages",
    headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
    body: chat(model),
  })),
  ...openrouter.map((model) => ({
    name: `openrouter ${model}`,
    key: env.OPENROUTER_API_KEY,
    url: "https://openrouter.ai/api/v1/chat/completions",
    headers: { Authorization: `Bearer ${env.OPENROUTER_API_KEY}` },
    body: chat(model),
  })),
  {
    name: "voyage embeddings",
    key: env.VOYAGE_API_KEY,
    url: "https://api.voyageai.com/v1/embeddings",
    headers: { Authorization: `Bearer ${env.VOYAGE_API_KEY}` },
    body: { model: "voyage-3.5-lite", input: ["ok"] },
  },
];

const said = async ({ key, url, headers, body }) => {
  if (!key) return "no key set";
  if (key !== key.trim() || /^["']|["']$/.test(key)) return "the key has a space, line break or quote around it";
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const text = await res.text();
  if (res.ok) return `answers (${res.status})`;
  let reason = text;
  try {
    const { error, detail } = JSON.parse(text);
    reason = error?.message ?? detail ?? text;
  } catch {
    // Not JSON; show it as it came.
  }
  return `refused (${res.status}): ${String(reason).replaceAll(key, "[key]").replace(/\b(sk|pa)-[\w*.-]+/g, "[key]").slice(0, 300)}`;
};

await Promise.all(
  checks.map(async (c) => console.log(`check-ai: ${c.name}: ${await said(c).catch((e) => `no answer: ${e.cause?.code ?? e.name}`)}`)),
);
