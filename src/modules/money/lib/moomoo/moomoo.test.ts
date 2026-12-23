import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMoomoo, moomooFetch } from "../../../../../e2e/mock-moomoo.mjs";
import { BrokerDeclined, BrokerError, BrokerSignedOut, marketDay, TokenRefused } from "../answers";
import type { Rates } from "../fx";
import { ask } from "./api";
import { listAccounts, readAccount, type Ask } from "./read";
import { approveLink, finishSignin, renew, startSignin } from "./signin";

const RATES: Rates = new Map([["EUR", 1], ["USD", 1], ["SGD", 1.25]]);
const BACK = "https://app.test/money/investments/moomoo";
const DAY = 86_400_000;

beforeEach(() => vi.stubEnv("MOOMOO_URL", "https://moomoo.test"));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
type Mock = ReturnType<typeof createMoomoo>;

/** Goes to the approval page and comes back, as a browser would. */
async function signIn(moomoo: Mock) {
  vi.stubGlobal("fetch", moomooFetch(moomoo));
  const pending = await startSignin(BACK);
  const back = new URL(moomoo.approve(new URL(approveLink(pending)).searchParams));
  expect(back.searchParams.get("state")).toBe(pending.state);
  return { pending, code: back.searchParams.get("code")! };
}
async function asker(moomoo: Mock): Promise<Ask> {
  const { pending, code } = await signIn(moomoo);
  const { access } = await finishSignin(pending, code);
  return (path, about) => ask(access, path, about);
}

describe("signing in to moomoo", () => {
  it("sends the person to moomoo with proof that only this sign-in can finish", async () => {
    const moomoo = createMoomoo();
    const { pending, code } = await signIn(moomoo);
    const link = new URL(approveLink(pending));
    expect(link.origin + link.pathname).toBe("https://moomoo.test/oauth2/authorize/confirm");
    expect(Object.fromEntries(link.searchParams)).toMatchObject({ client_id: "client-1", redirect_uri: BACK, code_challenge_method: "S256", response_type: "code" });
    expect(link.href).not.toContain(pending.verifier);
    expect(await finishSignin(pending, code)).toMatchObject({ access: "access-1", refresh: "refresh-1" });
    // The same code a second time, or with someone else's proof.
    await expect(finishSignin(pending, code)).rejects.toThrow(BrokerDeclined);
    const again = await signIn(moomoo);
    await expect(finishSignin({ ...again.pending, verifier: pending.verifier }, again.code)).rejects.toThrow(BrokerDeclined);
  });

  it("refuses a sign-in that could trade, or that can't read", async () => {
    for (const [scope, says] of [["trade:read trade:write accid:1", /Trading was allowed/], ["quote:read", /wasn't allowed/], ["", /wasn't allowed/]] as const) {
      const { pending, code } = await signIn(createMoomoo({ scope }));
      await expect(finishSignin(pending, code)).rejects.toThrow(says);
    }
  });

  it("keeps the renewal token moomoo gave first, and knows when it has ended", async () => {
    const moomoo = createMoomoo();
    const { pending, code } = await signIn(moomoo);
    const next = await renew(pending.clientId, await finishSignin(pending, code));
    expect(next).toMatchObject({ access: "access-2", refresh: "refresh-1" });
    moomoo.signOut();
    await expect(renew(pending.clientId, next)).rejects.toThrow(BrokerSignedOut);
  });
});

describe("reading a moomoo account", () => {
  const now = new Date();
  const read = async (moomoo: Mock, lastSync: Date | null = null) => {
    const working = await asker(moomoo);
    const [account] = await listAccounts(working);
    return readAccount(working, account, { rates: RATES, lastSync, now });
  };

  it("knows each account by the number its owner sees", async () => {
    expect(await listAccounts(await asker(createMoomoo()))).toEqual([
      { id: "281756479194114175", ending: "4455", currency: "SGD", markets: ["US", "SG"] },
      { id: "281756476993717634", ending: "4455", currency: "SGD", markets: [] },
    ]);
  });

  it("turns moomoo's answers into a statement", async () => {
    const moomoo = createMoomoo();
    const { statement, missing, faults, empty, unread } = await read(moomoo);
    expect([missing, faults, empty]).toEqual([[], [], false]);
    expect(statement).toMatchObject({ accountId: "281756479194114175", ending: "4455", currency: "SGD", values: [{ day: marketDay("USD", now), value: 9000.5 }] });
    expect(statement.positions).toEqual([
      // 8 shares bought at 500. moomoo's cost price of 480 counts the profit on two sold ones.
      expect.objectContaining({ externalId: "US.VOO", symbol: "VOO", quantity: 8, value: 4800, cost: 4000, fxToAccount: 1.25 }),
      expect.objectContaining({ externalId: "SG.D05", symbol: "D05", cost: null, fxToAccount: 1 }),
    ]);
    // The cancelled order bought nothing.
    expect(statement.trades.map((t) => [t.externalId, t.symbol, t.side, t.quantity, t.price])).toEqual([["3002", "VOO", "sell", 2, 580], ["3001", "VOO", "buy", 10, 500]]);
    // moomoo names no currency. The balances say one deposit was in US dollars and the other wasn't.
    expect(statement.flows.map((f) => [f.kind, f.amount, f.description])).toEqual([
      ["tax", -7.5, "VOO (Dividend Tax)"],
      ["dividend", 25, "VOO (Cash Dividend)"],
      ["deposit", 500, "Deposit"],
      ["deposit", 125, "Deposit"],
    ]);
    expect(unread).toEqual(["Reward #"]);
    // A year of orders, never more than 90 days at a time, and only markets with shares.
    const orders = moomoo.calls.filter(([m]) => m === "orders_history").map(([, a]) => a as Record<string, string>);
    expect(new Set(orders.map((o) => o.trd_market))).toEqual(new Set(["US", "SG"]));
    expect(Math.max(...orders.map((o) => Number(o.end) - Number(o.start)))).toBeLessThan(90 * DAY * 1000);
  });

  it("asks for less after the first update, and the same payment keeps its ID", async () => {
    const moomoo = createMoomoo();
    const first = await read(moomoo);
    moomoo.calls.length = 0;
    const later = await read(moomoo, new Date(now.getTime() - DAY));
    expect(moomoo.calls.filter(([m]) => m === "orders_history")).toHaveLength(2);
    expect(later.statement.flows.length).toBeGreaterThan(0);
    expect(first.statement.flows.map((f) => f.externalId)).toEqual(expect.arrayContaining(later.statement.flows.map((f) => f.externalId)));
  });

  it("makes no currency up, and says when it matters", async () => {
    const moomoo = createMoomoo();
    const whole = moomoo.answers.cash_logs;
    moomoo.answers.cash_logs = (q) => ({ ...whole(q), cash_logs: whole(q).cash_logs.map((r) => (r.symbol ? r : { ...r, balance: "12.34" })) });
    const { statement, missing } = await read(moomoo, new Date(now.getTime() - DAY));
    expect(statement.flows.some((f) => f.kind === "deposit")).toBe(false);
    expect(missing).toEqual(["the currency of 2 payments in or out"]);
  });

  it("keeps the rest when one part doesn't arrive, and says which", async () => {
    const moomoo = createMoomoo();
    moomoo.answers.orders_history = () => {
      throw new Error("down");
    };
    const { statement, missing, faults } = await read(moomoo);
    expect(missing).toEqual(["your trades"]);
    expect(faults).toHaveLength(1);
    expect(statement.positions).toHaveLength(2);
  });

  it("tells a stale token, a full minute and a refusal apart", async () => {
    const moomoo = createMoomoo();
    const working = await asker(moomoo);
    const answers = (...given: [number, object, HeadersInit?][]) => {
      let i = 0;
      vi.stubGlobal("fetch", async () => new Response(JSON.stringify(given[Math.min(i, given.length - 1)][1]), { status: given[Math.min(i, given.length - 1)][0], headers: given[Math.min(i++, given.length - 1)][2] }));
    };
    const busy: [number, object, HeadersInit] = [429, { code: -12011 }, { "Retry-After": "0" }];
    answers(busy, [200, { s: "ok", d: { accounts: [] } }]);
    expect(await working("/authorized_trd_accs")).toEqual({ accounts: [] });
    answers(busy);
    await expect(working("/authorized_trd_accs")).rejects.toThrow(/too many questions/);
    answers([401, { code: -12102 }]);
    await expect(working("/authorized_trd_accs")).rejects.toThrow(TokenRefused);
    answers([200, { s: "error", errcode: 485210003, errmsg: "No permission to access this account" }]);
    await expect(working("/1/funds")).rejects.toThrow(BrokerError);
    answers([200, { s: "error", errcode: 485210001, errmsg: "bad account 281756479194114175" }]);
    await expect(working("/1/funds")).rejects.toThrow("moomoo's funds answered 200 485210001: bad account …");
  });
});
