import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** A server that takes the request and never answers. */
const silent = (_url: unknown, init?: RequestInit) =>
  new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal!.reason)));

describe("turning text into numbers for search", () => {
  const realTimeout = AbortSignal.timeout.bind(AbortSignal);
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal("fetch", vi.fn(silent));
    vi.spyOn(AbortSignal, "timeout").mockImplementation(() => realTimeout(20));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it.each(["voyage", "openai"])("gives up on %s when it never answers", async (provider) => {
    vi.stubEnv("EMBEDDINGS_PROVIDER", provider);
    vi.stubEnv("VOYAGE_API_KEY", "test");
    vi.stubEnv("OPENAI_API_KEY", "test");
    const { getEmbeddingsProvider } = await import("./index");
    await expect(getEmbeddingsProvider().embed(["tides"])).rejects.toThrow(/timeout|aborted/i);
    expect(vi.mocked(AbortSignal.timeout).mock.calls[0][0]).toBeLessThanOrEqual(30_000);
  });
});
