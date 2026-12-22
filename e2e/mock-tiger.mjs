// Pretends to be Tiger Brokers: its sign-in server and its account gateway.
// Shapes follow Tiger's own open-source client. Every sign-in is approved on
// the second time of asking.

const DAY = 86_400_000;
const day = (ago) => new Date(Date.now() - ago * DAY).toISOString().slice(0, 10);

/** @param {{ scope?: string, orders?: object[] }} [options] */
export function createTiger({ scope = "api.account:read api.trade:read", orders } = {}) {
  let asked = 0;
  let issued = 0;
  const live = new Set();
  const calls = [];

  const issue = () => {
    issued += 1;
    live.clear();
    live.add(`access-${issued}`);
    return { access_token: `access-${issued}`, refresh_token: `refresh-${issued}`, token_type: "Bearer", expires_in: 3600, scope };
  };

  function signin(base, path, fields) {
    calls.push([path, fields]);
    switch (path) {
      case "/.well-known/oauth-authorization-server":
        return [200, {
          issuer: base,
          token_endpoint: `${base}/token`,
          registration_endpoint: `${base}/register`,
          device_authorization_endpoint: `${base}/device`,
          revocation_endpoint: `${base}/revoke`,
          scopes_supported: ["api.quote:read", "api.account:read", "api.trade:read", "api.trade:write"],
        }];
      case "/register":
        return [201, { client_id: "client-1" }];
      case "/device":
        asked = 0;
        return [200, { device_code: "device-1", user_code: "TGR-4821", verification_uri: `${base}/approve`, verification_uri_complete: `${base}/approve?code=TGR-4821`, expires_in: 600, interval: 1 }];
      case "/token":
        if (fields.grant_type === "refresh_token") {
          return fields.refresh_token === `refresh-${issued}` ? [200, issue()] : [400, { error: "invalid_grant" }];
        }
        asked += 1;
        return asked < 2 ? [400, { error: "authorization_pending" }] : [200, issue()];
      case "/revoke":
        live.clear();
        return [200, {}];
    }
    return null;
  }

  const answers = {
    accounts: () => ({ items: [
      { account: "50123456", accountType: "STANDARD", status: "Funded", capability: "RegTMargin" },
      { account: "20990000000000001", accountType: "PAPER", status: "Open" },
    ] }),
    prime_assets: () => ({ accountId: "50123456", segments: [
      { category: "S", currency: "USD", netLiquidation: 2600, consolidatedSegTypes: ["SEC", "FUND"] },
      { category: "C", currency: "USD", netLiquidation: 400 },
    ] }),
    positions: ({ sec_type }) => ({ items: sec_type !== "STK" ? [] : [
      { symbol: "AAPL", name: "Apple", secType: "STK", market: "US", currency: "USD", contractId: 14, position: 105, positionScale: 1, averageCost: 200, latestPrice: 220, marketValue: 2310, multiplier: 1 },
      { symbol: "00700", name: "TENCENT", secType: "STK", market: "HK", currency: "HKD", contractId: 700, position: 1, positionScale: 0, averageCost: 0, latestPrice: 400, marketValue: 400, multiplier: 1 },
    ] }),
    analytics_asset: () => ({ history: [
      { date: Date.parse(`${day(400)}T00:00:00+08:00`), asset: 0 },
      { date: Date.parse(`${day(20)}T00:00:00+08:00`), asset: 2000, deposit: 2000, withdrawal: 0 },
      { date: Date.parse(`${day(10)}T00:00:00+08:00`), asset: 2900, deposit: 500, withdrawal: 0 },
    ] }),
    filled_orders: ({ start_date, end_date }) => ({ items: (orders ?? [
      { id: "31318009878020096", symbol: "AAPL", name: "Apple", secType: "STK", currency: "USD", action: "BUY", filledQuantity: 105, filledQuantityScale: 1, avgFillPrice: 200, commission: 1.5, gst: 0.1, latestTime: Date.now() - 15 * DAY },
      { id: "31318009878020097", symbol: "USD.HKD", secType: "CASH", currency: "HKD", action: "BUY", filledQuantity: 500, avgFillPrice: 7.8, latestTime: Date.now() - 14 * DAY },
    ]).filter((o) => o.latestTime > start_date && o.latestTime <= end_date) }),
    fund_details: () => ({ page: 1, limit: 100, itemCount: 2, pageCount: 1, items: [
      { id: 901, type: "Dividend", desc: "Cash dividend", contractName: "Apple", currency: "USD", amount: 12, businessDate: day(5) },
      { id: 902, type: "Dividend tax", desc: "Withholding tax", contractName: "Apple", currency: "USD", amount: -3.6, businessDate: day(5) },
    ] }),
  };

  function gateway(authorization, sent) {
    if (!live.has(String(authorization).replace("Bearer ", ""))) return [401, { code: 4, message: "unauthorized" }];
    const about = JSON.parse(sent.biz_content);
    calls.push([sent.method, about]);
    const answer = answers[sent.method];
    // Tiger sends its data as text as often as not.
    return answer ? [200, { code: 0, message: "success", data: JSON.stringify(answer(about)) }] : [200, { code: 1000, message: "no such method" }];
  }

  /** Stops accepting the access token, as if its hour were up. */
  const expire = () => live.clear();
  /** Stops accepting the renewal token too, as after a month away. */
  const signOut = () => {
    live.clear();
    issued += 100;
  };
  return { signin, gateway, calls, expire, signOut, answers };
}

/** `fetch`, for tests that run without a server. */
export const tigerFetch = (tiger, base = "https://tiger.test") => async (input, init = {}) => {
  const url = new URL(String(input));
  const reply = ([status, data]) => new Response(JSON.stringify(data), { status });
  if (url.pathname === "/gateway") return reply(tiger.gateway(init.headers.Authorization, JSON.parse(init.body)));
  const fields = init.body instanceof URLSearchParams ? Object.fromEntries(init.body) : init.body ? JSON.parse(init.body) : {};
  return reply(tiger.signin(base, url.pathname, fields) ?? [404, {}]);
};
