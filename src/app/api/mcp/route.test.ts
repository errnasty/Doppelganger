import { beforeEach, expect, it, vi } from "vitest";

const found: { id: string }[][] = [];
const query = { from: () => query, leftJoin: () => query, where: () => query, orderBy: () => query, limit: async () => found.shift() ?? [] };
vi.mock("@/lib/db", () => ({ db: { select: () => query } }));
const { POST } = await import("./route");

const search = async () => {
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "search_second_brain", arguments: { query: "anything" } } });
  return (await POST(new Request("http://app/api/mcp", { method: "POST", headers: { "x-mcp-token": "key", "content-type": "application/json" }, body }))).text();
};

beforeEach(() => {
  found.length = 0;
  vi.stubEnv("MCP_TOKEN", "key");
});

it("opens nobody's library when its address belongs to nobody", async () => {
  vi.stubEnv("MCP_USER_EMAIL", "nobody@example.com");
  found.push([], [{ id: "ada" }]);
  expect(await search()).toContain("Could not resolve");
});

it("opens the only library there is when no address is set", async () => {
  vi.stubEnv("MCP_USER_EMAIL", "");
  found.push([{ id: "ada" }]);
  const answer = JSON.parse(await search());
  expect(answer.error).toBeUndefined();
  expect(answer.result).toBeDefined();
});
