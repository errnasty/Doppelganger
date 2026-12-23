import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTiger, tigerFetch } from "../../../../../e2e/mock-tiger.mjs";
import type { Rates } from "../fx";
import { BrokerDeclined, BrokerSignedOut, marketDay, TokenRefused } from "../answers";
import { ask, parse } from "./api";
import { listAccounts, readAccount, type Ask } from "./read";
import { checkSignin, renew, startSignin } from "./signin";

const RATES: Rates = new Map([["EUR", 1], ["USD", 1.1], ["HKD", 8.8], ["SGD", 1.5]]);

beforeEach(() => {
  vi.stubEnv("TIGER_SIGNIN_URL", "https://tiger.test");
  vi.stubEnv("TIGER_API_URL", "https://tiger.test/gateway");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
const answerAs = (tiger: ReturnType<typeof createTiger>) => (vi.stubGlobal("fetch", tigerFetch(tiger)), tiger);

async function signIn(tiger: ReturnType<typeof createTiger>) {
  answerAs(tiger);
  const { clientId, pending } = await startSignin(null);
  expect(await checkSignin(clientId, pending)).toEqual({ state: "waiting", every: 1 });
  return { clientId, pending, result: await checkSignin(clientId, pending) };
}

describe("signing in to Tiger", () => {
  it("asks only to read, and waits for the person", async () => {
    const tiger = createTiger();
    const { pending, result } = await signIn(tiger);
    expect(tiger.calls.find(([path]) => path === "/device")![1]).toEqual({ client_id: "client-1", scope: "api.account:read api.trade:read" });
    expect(pending).toMatchObject({ userCode: "TGR-4821", link: "https://tiger.test/approve?code=TGR-4821", filledIn: true });
    expect(result).toMatchObject({ state: "in", tokens: { access: "access-1", refresh: "refresh-1" } });
  });

  it("refuses a sign-in that could trade, and hands it back", async () => {
    const tiger = createTiger({ scope: "api.account:read api.trade:read api.trade:write" });
    await expect(signIn(tiger)).rejects.toThrow(BrokerDeclined);
    expect(tiger.calls.at(-1)).toEqual(["/revoke", { token: "refresh-1", token_type_hint: "refresh_token", client_id: "client-1" }]);
  });

  it("never sends anything to an address that isn't secure", async () => {
    const tiger = createTiger();
    const real = tigerFetch(tiger);
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
      String(url).includes("well-known")
        ? new Response(JSON.stringify({ token_endpoint: "http://elsewhere.test/token", registration_endpoint: "https://tiger.test/register", device_authorization_endpoint: "https://tiger.test/device" }))
        : real(url, init),
    );
    await expect(startSignin(null)).rejects.toThrow(/token_endpoint/);
    expect(tiger.calls).toEqual([]);
  });

  it("knows when only a new sign-in will do", async () => {
    const tiger = createTiger();
    const { clientId, result } = await signIn(tiger);
    const tokens = (result as { tokens: Parameters<typeof renew>[1] }).tokens;
    const next = await renew(clientId, tokens);
    expect(next).toMatchObject({ access: "access-2", refresh: "refresh-2" });
    await expect(renew(clientId, tokens)).rejects.toThrow(BrokerSignedOut);
  });
});

describe("reading a Tiger account", () => {
  const now = new Date();
  async function asker(tiger = createTiger()): Promise<Ask> {
    const { result } = await signIn(tiger);
    const { access } = (result as { tokens: { access: string } }).tokens;
    return (method, about) => ask(access, method, about);
  }

  it("leaves practice accounts out", async () => {
    expect(await listAccounts(await asker())).toEqual(["50123456"]);
  });

  it("turns Tiger's answers into a statement", async () => {
    const tiger = createTiger();
    const { statement, missing, faults } = await readAccount(await asker(tiger), "50123456", { rates: RATES, first: true, now });
    expect([missing, faults]).toEqual([[], []]);
    expect(statement).toMatchObject({ accountId: "50123456", currency: "USD" });
    // Both parts of the account, and nothing from before it was opened.
    expect(statement.values.map((v) => v.value)).toEqual([2000, 2900, 3000]);
    expect(statement.positions).toEqual([
      expect.objectContaining({ externalId: "14", symbol: "AAPL", quantity: 10.5, price: 220, value: 2310, cost: 2100, fxToAccount: 1, day: marketDay("USD", now) }),
      // A cost of zero is Tiger not knowing, so no gain is made up from it.
      expect.objectContaining({ externalId: "700", currency: "HKD", cost: null, day: marketDay("HKD", now) }),
    ]);
    expect(statement.positions![1].fxToAccount).toBeCloseTo(0.125);
    // Changing dollars isn't a trade.
    expect(statement.trades).toEqual([expect.objectContaining({ externalId: "31318009878020096", side: "buy", quantity: 10.5, price: 200, fee: 1.6 })]);
    expect(statement.flows.map((f) => [f.kind, f.amount, f.description])).toEqual([
      ["deposit", 2000, "Deposit"],
      ["deposit", 500, "Deposit"],
      ["dividend", 12, "AAPL (Dividend Cash dividend)"],
      ["tax", -3.6, "AAPL (Dividend tax Withholding tax)"],
    ]);
    // A year of orders, never more than 90 days at a time.
    const windows = tiger.calls.filter(([m]) => m === "filled_orders").map(([, a]) => a as { start_date: number; end_date: number });
    expect(windows).toHaveLength(5);
    expect(Math.max(...windows.map((w) => w.end_date - w.start_date))).toBeLessThan(90 * 86_400_000);
    const covered = Math.max(...windows.map((w) => w.end_date)) - Math.min(...windows.map((w) => w.start_date));
    expect(covered).toBe(365 * 86_400_000);
  });

  it("asks again in halves when a window holds more orders than fit", async () => {
    const orders = Array.from({ length: 180 }, (_, i) => ({ id: `o${i}`, symbol: "A", secType: "STK", currency: "USD", action: "SELL", filledQuantity: 1, avgFillPrice: 1, latestTime: now.getTime() - i * 3 * 3_600_000 }));
    const tiger = createTiger({ orders });
    const whole = tiger.answers.filled_orders;
    tiger.answers.filled_orders = (about) => ({ items: whole(about).items.slice(0, 100) });
    const { statement } = await readAccount(await asker(tiger), "50123456", { rates: RATES, first: false, now });
    expect(new Set(statement.trades.map((t) => t.externalId)).size).toBe(180);
    expect(statement.trades[0].side).toBe("sell");
  });

  it("keeps the rest when one part doesn't arrive, and says which", async () => {
    const tiger = createTiger();
    tiger.answers.fund_details = () => { throw new Error("down"); };
    const working = await asker(tiger);
    const { statement, missing, faults } = await readAccount(working, "50123456", { rates: new Map([["USD", 1.1]]), first: false, now });
    expect(missing).toEqual(["00700, because there's no exchange rate for HKD", "your dividends"]);
    expect(faults).toHaveLength(1);
    expect(statement.positions).toHaveLength(1);
    expect(statement.trades).toHaveLength(1);
  });

  it("tells a stale token from other refusals", async () => {
    const tiger = createTiger();
    const working = await asker(tiger);
    tiger.expire();
    await expect(working("accounts", {})).rejects.toThrow(TokenRefused);
  });
});

it("keeps every digit of an order number", () => {
  expect(parse('{"id":31318009878020096123,"n":2.5,"ok":[7]}')).toEqual({ id: "31318009878020096123", n: 2.5, ok: [7] });
  expect(parse("<html>")).toBeNull();
});

it("puts a price on the last day its market opened", () => {
  // Tuesday 06:40 UTC: still Monday's close in New York, already Tuesday in Hong Kong.
  const tuesday = new Date("2026-12-22T06:40:00Z");
  expect([marketDay("USD", tuesday), marketDay("HKD", tuesday)]).toEqual(["2026-12-21", "2026-12-22"]);
  const sunday = new Date("2026-12-20T12:00:00Z");
  expect([marketDay("USD", sunday), marketDay("SGD", sunday)]).toEqual(["2026-12-18", "2026-12-18"]);
});
