// Stand-ins for the services the app talks to, so the signed-in tests need no
// accounts, keys or network: Supabase sign-in, Voyage embeddings, Anthropic and
// OpenRouter, which only has credit for the default model. The app reaches the last three through redirect-apis.mjs.
import { library } from "./mock-library.mjs";
import { yahoo } from "./mock-yahoo.mjs";
import { generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { createServer } from "node:http";
import { createMoomoo } from "./mock-moomoo.mjs";
import { createTiger } from "./mock-tiger.mjs";
import { mockVitals } from "./mock-vitals.mjs";
import { CROWD } from "./crowd/people.mjs";
import { ABOUT_WEEK, ANSWER, planReply, DEFAULT_MODEL, LOOK_USER, MOCK_PORT, MONEY_USER, NEWCOMERS, PASSWORD, STRANGER, TABS_USER, READER, UPLOAD_USER, USER, SERVICE_KEY, USES_TOOL } from "./fixtures.mjs";

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const expiresAt = () => Math.floor(Date.now() / 1000) + 3600;
// Signed the way Supabase signs, so the app can check a token by itself.
const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const KID = "e2e-key";
const token = (claims) => {
  const said = `${b64({ alg: "ES256", kid: KID, typ: "JWT" })}.${b64(claims)}`;
  return `${said}.${sign("sha256", Buffer.from(said), { key: privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url")}`;
};
const userOf = ({ id, email }) => ({
  id,
  aud: "authenticated",
  role: "authenticated",
  email,
  app_metadata: {},
  user_metadata: {},
  created_at: "2026-01-01T00:00:00Z",
});
const accounts = [USER, MONEY_USER, UPLOAD_USER, LOOK_USER, TABS_USER, READER, STRANGER, ...NEWCOMERS].map((person) => ({
  token: token({ sub: person.id, email: person.email, role: "authenticated", aud: "authenticated", exp: expiresAt() }),
  user: userOf(person),
}));
const tiger = createTiger();
const moomoo = createMoomoo();
const prompts = [];
/** What isn't streamed: the training plan, or the usual answer. */
function written(asked, model) {
  const prompt = JSON.stringify(asked);
  if (!prompt.includes("one person's training plan")) return ANSWER;
  prompts.push({ prompt, model });
  return JSON.stringify(planReply());
}
/** Everyone else has a watch. */
const noWatch = new Set([UPLOAD_USER, ...NEWCOMERS].map((u) => u.id));
const watchless = (id) => (noWatch.has(id) ? id : null);
/** Until when Body's server is asleep for someone, as it is when nobody has used the app for a while. */
const asleep = new Map();
/**
 * The crowd's sessions work as Supabase's do: a token runs out, and what renews
 * it is good for once. Used again within ten seconds it gives the session it gave
 * before; after that the session is over, as someone may have stolen it.
 */
const REUSE_MS = 10_000;
/** How long the next sign-in's token lasts for someone, in seconds. */
const shortLived = new Map();
const sessions = new Map();
const renewals = [];
function startSession(person, family = { over: false }) {
  const seconds = shortLived.get(person.id) ?? 3600;
  shortLived.delete(person.id);
  const exp = Math.floor(Date.now() / 1000) + seconds;
  const given = {
    access_token: token({ sub: person.id, email: person.email, role: "authenticated", aud: "authenticated", exp, session: randomUUID() }),
    refresh_token: randomUUID(),
    token_type: "bearer",
    expires_in: seconds,
    expires_at: exp,
    user: userOf(person),
  };
  sessions.set(given.refresh_token, { person, given, family, next: null, usedAt: null });
  byAccess.set(given.access_token, { token: given.access_token, user: given.user, exp, family });
  return given;
}
const byAccess = new Map();
function renew(refresh) {
  const kept = sessions.get(refresh);
  renewals.push({ id: kept?.person.id ?? null, at: Date.now() });
  if (!kept || kept.family.over) return null;
  if (kept.next) {
    if (Date.now() - kept.usedAt < REUSE_MS) return kept.next;
    kept.family.over = true;
    return null;
  }
  kept.usedAt = Date.now();
  return (kept.next = startSession(kept.person, kept.family));
}
const signedIn = (req) => {
  const bearer = req.headers.authorization?.replace("Bearer ", "");
  const known = byAccess.get(bearer);
  if (known) return known.exp * 1000 > Date.now() && !known.family.over ? known : undefined;
  return accounts.find((a) => a.token === bearer);
};
/** What a stand-in AI says to one of the crowd: their own question back, with every mark it was shown. */
const echo = (prompt) => `I was shown ${[...new Set(prompt.match(/mk\d\dxq/g) ?? [])].join(", ")}.`;

async function body(req) {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  if (!raw) return {};
  return req.headers["content-type"]?.includes("form-urlencoded") ? Object.fromEntries(new URLSearchParams(raw)) : JSON.parse(raw);
}

async function answer(req, res) {
  const url = new URL(req.url, `http://localhost:${MOCK_PORT}`);
  const json = (status, data) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
  };
  res.setHeader("Access-Control-Allow-Origin", req.headers.origin ?? "*");
  res.setHeader("Access-Control-Allow-Headers", req.headers["access-control-request-headers"] ?? "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
  if (req.method === "OPTIONS") return res.writeHead(204).end();

  // The newest one with this question in it: other tests ask things at the same time.
  if (url.pathname === "/last-prompt") {
    const found = prompts.findLast((p) => p.prompt.includes(url.searchParams.get("asked")));
    return json(200, found ?? { prompt: "", model: null });
  }
  if (url.pathname === "/health") return json(200, { ok: true });
  if (url.pathname === "/short-lived") {
    const { id, seconds } = await body(req);
    shortLived.set(id, seconds);
    return json(200, {});
  }
  if (url.pathname === "/renewals") return json(200, renewals.filter((r) => r.id === url.searchParams.get("id")).length);
  if (url.pathname === "/news") {
    res.writeHead(200, { "Content-Type": "text/html" });
    return res.end(`<html><head><link rel="alternate" type="application/rss+xml" href="/rss/index.xml"></head></html>`);
  }
  // The one news site that can be followed here.
  if (url.pathname === "/rss/index.xml") {
    const items = [1, 2, 3].map(
      (n) =>
        `<item><title>Made-up story ${n}</title><link>https://example.com/story-${n}</link><guid>story-${n}</guid><pubDate>${new Date(Date.now() - n * 60_000).toUTCString()}</pubDate><description>What happened in story ${n}, told in a sentence or two.</description></item>`,
    );
    res.writeHead(200, { "Content-Type": "application/rss+xml" });
    return res.end(`<?xml version="1.0"?><rss version="2.0"><channel><title>The Verge</title><link>https://example.com</link><description>Made up</description>${items.join("")}</channel></rss>`);
  }

  // Signing up goes straight in, as it does when addresses needn't be confirmed.
  if (url.pathname === "/auth/v1/token" || url.pathname === "/auth/v1/signup") {
    const { email, password, refresh_token } = await body(req);
    if (refresh_token && refresh_token !== "e2e-refresh") {
      const given = renew(refresh_token);
      return given ? json(200, given) : json(400, { code: "refresh_token_already_used", msg: "Invalid Refresh Token: Already Used" });
    }
    const person = CROWD.find((p) => p.email === email);
    if (person && password === PASSWORD) return json(200, startSession(person));
    const account = accounts.find((a) => a.user.email === email);
    if (!account || password !== PASSWORD) {
      return json(400, { code: "invalid_credentials", msg: "Invalid login credentials" });
    }
    return json(200, {
      access_token: account.token,
      refresh_token: "e2e-refresh",
      token_type: "bearer",
      expires_in: 3600,
      expires_at: expiresAt(),
      user: account.user,
    });
  }
  if (url.pathname === "/auth/v1/.well-known/jwks.json") {
    return json(200, { keys: [{ ...publicKey.export({ format: "jwk" }), kid: KID, alg: "ES256", use: "sig", key_ops: ["verify"] }] });
  }
  if (url.pathname === "/auth/v1/user") {
    const account = signedIn(req);
    return account
      ? json(200, account.user)
      : json(401, { code: "bad_jwt", msg: "invalid JWT" });
  }
  if (url.pathname === "/auth/v1/logout") return res.writeHead(204).end();

  if (url.pathname === "/v1/embeddings") {
    const { input } = await body(req);
    const embedding = Array.from({ length: 1024 }, (_, i) => (i === 0 ? 1 : 0));
    return json(200, { data: input.map(() => ({ embedding })), usage: { total_tokens: 1 } });
  }

  // A passage scores the share of the question's longer words that it has.
  if (url.pathname === "/v1/rerank") {
    const { query, documents } = await body(req);
    const wanted = query.toLowerCase().match(/[a-z]{5,}/g) ?? [];
    const score = (text) => wanted.filter((w) => text.toLowerCase().includes(w)).length / Math.max(1, wanted.length);
    return json(200, { data: documents.map((text, index) => ({ index, relevance_score: score(text) })) });
  }

  // Two months' worth at what this key has used.
  if (url.pathname === "/api/v1/credits") return json(200, { data: { total_credits: 10, total_usage: 5.5 } });
  // The same each day: a month's worth on the 1st would leave days of credit, and ask for a top up.
  if (url.pathname === "/api/v1/key") return json(200, { data: { usage_daily: 0.05, usage_weekly: 0.3, usage_monthly: 0.05 * new Date().getUTCDate(), limit_remaining: null } });

  if (url.pathname === "/api/v1/chat/completions") {
    const { stream, model, messages, tools } = await body(req);
    if (model !== DEFAULT_MODEL) return json(402, { error: { code: 402, message: "Insufficient credits" } });
    const said = { id: "gen_e2e", created: 1, model };
    const usage = { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30, cost: 0.0004 };
    if (!stream) {
      const content = written({ messages }, model);
      const choice = { index: 0, message: { role: "assistant", content }, finish_reason: "stop" };
      return json(200, { ...said, object: "chat.completion", choices: [choice], usage });
    }
    prompts.push({ prompt: JSON.stringify(messages), model });
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    const send = (delta, finish_reason = null, more = {}) =>
      res.write(`data: ${JSON.stringify({ ...said, object: "chat.completion.chunk", choices: [{ index: 0, delta, finish_reason }], ...more })}\n\n`);
    // A turn that needs a tool asks for it, and answers once it's told what came of it.
    const asked = String(messages.findLast((m) => m.role === "user")?.content).split("QUESTION:\n").at(-1);
    const use = tools && USES_TOOL[asked];
    if (use && messages.at(-1).role !== "tool") {
      send({ role: "assistant", tool_calls: [{ index: 0, id: "call_e2e", type: "function", function: { name: use.name, arguments: JSON.stringify(use.input) } }] });
      send({}, "tool_calls", { usage });
      return res.end("data: [DONE]\n\n");
    }
    const marked = /mk\d\dxq/.test(asked);
    for (const content of (marked ? echo(JSON.stringify(messages)) : use ? use.then : asked === ABOUT_WEEK.asked ? ABOUT_WEEK.answer : ANSWER).split(/(?<= )/)) send({ role: "assistant", content });
    send({}, "stop", { usage });
    return res.end("data: [DONE]\n\n");
  }

  if (url.pathname === "/v1/messages") {
    const { stream, model, messages, system } = await body(req);
    // For tests that check what leaves the app. Only streamed answers: Ask's.
    if (stream) prompts.push({ prompt: JSON.stringify(messages), model });
    const message = {
      id: "msg_e2e",
      type: "message",
      role: "assistant",
      model,
      content: [],
      stop_reason: null,
      stop_sequence: null,
      usage: { input_tokens: 10, output_tokens: 1 },
    };
    if (!stream) {
      return json(200, {
        ...message,
        content: [{ type: "text", text: written({ messages, system }, model) }],
        stop_reason: "end_turn",
      });
    }
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    const send = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    send("message_start", { message });
    send("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
    for (const word of ANSWER.split(/(?<= )/)) {
      send("content_block_delta", { index: 0, delta: { type: "text_delta", text: word } });
    }
    send("content_block_stop", { index: 0 });
    send("message_delta", {
      delta: { stop_reason: "end_turn", stop_sequence: null },
      usage: { output_tokens: 20 },
    });
    send("message_stop", {});
    return res.end();
  }

  // Vitals, under its own prefix. Like the real one, it wants the user's token.
  const internal = url.pathname.match(/^\/vitals\/internal\/users\/([^/]+)(\/.+)$/);
  if (internal) {
    if (req.headers["x-service-key"] !== SERVICE_KEY) return json(401, { detail: "no key" });
    const [, id, path] = internal;
    const [status, data] = mockVitals(req.method, path, await body(req), url.searchParams, watchless(id)) ?? [404, null];
    return json(status, data);
  }
  if (url.pathname === "/sleep") {
    const { id, ms } = await body(req);
    asleep.set(id, Date.now() + ms);
    return json(200, {});
  }
  if (url.pathname.startsWith("/vitals/")) {
    const account = signedIn(req);
    if (!account) return json(401, { detail: "no token" });
    const path = url.pathname.slice("/vitals".length);
    await new Promise((resolve) => setTimeout(resolve, (asleep.get(account.user.id) ?? 0) - Date.now()));
    const [status, data] = mockVitals(req.method, path, await body(req), url.searchParams, watchless(account.user.id)) ?? [404, null];
    const person = CROWD.find((p) => p.id === account.user.id);
    if (person && path === "/today" && data?.brief) return json(status, { ...data, brief: { body: `You slept well, ${person.mark}.` } });
    return status === 204 ? res.writeHead(204).end() : json(status, data);
  }

  if (url.pathname.startsWith("/yahoo/")) return json(...yahoo(url));

  if (url.pathname.startsWith("/library/")) {
    const found = library(url);
    if (found?.picture) return res.writeHead(200, { "content-type": "image/png" }).end(found.picture);
    return found ? json(200, found.json) : res.writeHead(404).end();
  }

  if (url.pathname.startsWith("/moomoo/")) {
    const path = url.pathname.slice("/moomoo".length);
    if (path === "/oauth2/authorize/confirm") return res.writeHead(302, { location: moomoo.approve(url.searchParams) }).end();
    const answer = path.startsWith("/api/")
      ? moomoo.api(req.headers.authorization, path, url.searchParams)
      : moomoo.signin(path, await body(req));
    if (answer) return json(...answer);
  }

  if (url.pathname.startsWith("/tiger/")) {
    const path = url.pathname.slice("/tiger".length);
    const answer =
      path === "/gateway"
        ? tiger.gateway(req.headers.authorization, await body(req))
        : tiger.signin(`http://localhost:${MOCK_PORT}/tiger`, path, await body(req));
    if (answer) return json(...answer);
  }

  json(404, { error: `mock backend has no ${req.method} ${url.pathname}` });
}

// One answer that goes wrong doesn't take the rest of them down.
createServer((req, res) =>
  answer(req, res).catch((err) => {
    console.error(`mock backend: ${req.method} ${req.url}`, err);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }),
).listen(MOCK_PORT, () => console.log(`mock backend on ${MOCK_PORT}`));
