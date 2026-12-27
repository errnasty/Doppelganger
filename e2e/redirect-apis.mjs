// Loaded into the app server with NODE_OPTIONS=--import during e2e runs: sends
// its Voyage, Anthropic and OpenRouter calls, and two news sites, to the mock backend.
import { MOCK_PORT } from "./fixtures.mjs";

const HOSTS = new Set(["api.voyageai.com", "api.anthropic.com", "openrouter.ai", "www.theverge.com", "harbour-news.test"]);
const realFetch = globalThis.fetch;

globalThis.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (!HOSTS.has(url.hostname)) return realFetch(input, init);
  const target = `http://localhost:${MOCK_PORT}${url.pathname}${url.search}`;
  return realFetch(input instanceof Request ? new Request(target, input) : target, init);
};
