// Pretends to be moomoo: its sign-in and its account questions. Shapes follow
// moomoo's published pages. Its approval page says yes at once.
import { createHash } from "node:crypto";

const DAY = 86_400_000;
const pad = (n) => String(n).padStart(2, "0");
/** moomoo writes the month first. */
const written = (ago, time = "10:30:00") => {
  const d = new Date(Date.now() - ago * DAY);
  return `${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCDate())}/${d.getUTCFullYear()} ${time}`;
};
const micro = (ago) => (Date.now() - ago * DAY) * 1000;

/** @param {{ scope?: string, says?: "yes" | "no" }} [options] */
export function createMoomoo({ scope = "quote:read trade:read accid:281756479194114175", says = "yes" } = {}) {
  let issued = 0;
  let clients = 0;
  let refresh = null;
  const live = new Set();
  const calls = [];
  const asked = new Map();

  const issue = (extra = {}) => {
    issued += 1;
    live.clear();
    live.add(`access-${issued}`);
    return { access_token: `access-${issued}`, token_type: "Bearer", expires_in: 7200, scope, ...extra };
  };

  /** Where the approval page sends the browser. */
  function approve(query) {
    const q = Object.fromEntries(query);
    asked.set("code-1", q);
    const back = new URL(q.redirect_uri);
    if (says === "yes") back.searchParams.set("code", "code-1");
    else back.searchParams.set("error", "access_denied");
    back.searchParams.set("state", q.state);
    return back.href;
  }

  function signin(path, fields) {
    calls.push([path, fields]);
    if (path === "/oauth2/register") {
      clients += 1;
      return [201, { client_id: `client-${clients}`, redirect_uris: fields.redirect_uris, scope: "quote:read quote:write trade:read trade:write accid:*" }];
    }
    if (path !== "/oauth2/token") return null;
    if (fields.grant_type === "refresh_token") return fields.refresh_token === refresh ? [200, issue()] : [400, { error: "invalid_grant" }];
    const about = asked.get(fields.code);
    asked.delete(fields.code);
    const proven = about && createHash("sha256").update(fields.code_verifier).digest("base64url") === about.code_challenge;
    if (!proven || about.redirect_uri !== fields.redirect_uri || about.client_id !== fields.client_id) return [400, { error: "invalid_grant" }];
    refresh = `refresh-${issued + 1}`;
    return [200, issue({ refresh_token: refresh })];
  }

  const holding = (more) => ({ position_side: "LONG", security_type: "STOCK", cost_price_valid: true, pl_val_valid: true, ...more });
  const order = (more) => ({ order_type: "LIMIT", order_status: "FILLED_ALL", security_type: "STOCK", currency: "USD", ...more });
  const answers = {
    authorized_trd_accs: () => ({ accounts: [
      { account_id: 281756479194114175, account_id_str: "281756479194114175", security_firm: "FUTUSG", enable_market: [2, 6, 14], univs_account_card_number: "1001000000004455", display_name: "Margin Account (4455) - Securities", acc_type: "margin" },
      { account_id: 281756476993717634, account_id_str: "281756476993717634", security_firm: "FUTUSG", enable_market: [5], univs_account_card_number: "1001000000004455", display_name: "Margin Account (4455) - Futures", acc_type: "margin" },
    ] }),
    funds: (_q, account) => account.endsWith("7634")
      ? { total_assets: "0", cash: "0", currency: "SGD", sg_cash: "0", us_cash: "0", my_cash: "" }
      : { total_assets: "9000.50", cash: "1500", currency: "SGD", sg_cash: "1000.00", us_cash: "350.00", hk_cash: "0", my_cash: "" },
    positions: (_q, account) => account.endsWith("7634") ? [] : [
      // Some was sold at a profit, so moomoo's own cost price is lower than what was paid.
      holding({ code: "US.VOO", stock_name: "Vanguard S&P 500", qty: "8", currency: "USD", nominal_price: "600", market_val: "4800", cost_price: "480", pl_val: "960", unrealized_pl: "800", realized_pl: "160" }),
      holding({ code: "SG.D05", stock_name: "DBS", qty: "20", currency: "SGD", nominal_price: "55", market_val: "1100", cost_price: "0", cost_price_valid: false, pl_val: "0", unrealized_pl: "", realized_pl: "" }),
    ],
    orders_history: (q) => {
      const all = q.trd_market !== "US" ? [] : [
        order({ order_id: "3001", side: "BUY", code: "US.VOO", stock_name: "Vanguard S&P 500", dealt_qty: "10", dealt_avg_price: "500", updated_time: micro(100) }),
        order({ order_id: "3002", side: "SELL", code: "US.VOO", stock_name: "Vanguard S&P 500", dealt_qty: "2", dealt_avg_price: "580", updated_time: micro(12) }),
        order({ order_id: "3003", side: "BUY", code: "US.VOO", order_status: "CANCELLED_ALL", dealt_qty: "0", dealt_avg_price: "0", updated_time: micro(11) }),
      ];
      return { orders: all.filter((o) => o.updated_time > Number(q.start) && o.updated_time <= Number(q.end)), page_flag: "", completed: true };
    },
    // Two to a page. The US balance ends at 350 and the Singapore one at 1,000.
    cash_logs: (q) => {
      const all = [
        { transaction_name: "Dividend Tax", created_time: written(5, "09:00:01"), cash_change: "-6.00", balance: "350.00", symbol: "VOO" },
        { transaction_name: "Cash Dividend", created_time: written(5, "09:00:00"), cash_change: "20.00", balance: "356.00", symbol: "VOO" },
        { transaction_name: "Deposit", created_time: written(6), cash_change: "500.00", balance: "1000.00", symbol: "" },
        { transaction_name: "Deposit", created_time: written(7), cash_change: "100.00", balance: "336.00", symbol: "" },
        { transaction_name: "Stock Sell Executed", created_time: written(12), cash_change: "1160.00", balance: "236.00", symbol: "VOO" },
        { transaction_name: "Reward 88", created_time: written(13), cash_change: "5.00", balance: "500.00", symbol: "" },
      ].filter((r) => Date.parse(`${r.created_time} UTC`) * 1000 >= Number(q.begin_time));
      const from = Number(q.page_flag || 0);
      return { cash_logs: all.slice(from, from + 2), page_flag: String(from + 2), completed: from + 2 >= all.length };
    },
  };

  function api(authorization, path, query) {
    if (!live.has(String(authorization).replace("Bearer ", ""))) return [401, { code: -12102, message: "Request token expired", trace_id: "t" }];
    const [, account, name] = /^\/api\/v1\.0\/accounts\/(?:(\d+)\/)?(\w+)$/.exec(path) ?? [];
    const answer = answers[name];
    if (!answer) return [404, { s: "error", errcode: 404, errmsg: "no such path" }];
    const about = Object.fromEntries(query);
    calls.push([name, about]);
    return [200, { s: "ok", d: answer(about, account ?? "") }];
  }

  return {
    approve, signin, api, calls, answers,
    /** Stops accepting the access token, as if its two hours were up. */
    expire: () => live.clear(),
    /** Ends the sign-in, as moomoo does after two weeks. */
    signOut: () => {
      live.clear();
      refresh = null;
    },
  };
}

/** `fetch`, for tests that run without a server. */
export const moomooFetch = (moomoo) => async (input, init = {}) => {
  const url = new URL(String(input));
  const reply = ([status, data]) => new Response(JSON.stringify(data), { status });
  if (url.pathname.startsWith("/api/")) return reply(moomoo.api(init.headers.Authorization, url.pathname, url.searchParams));
  const fields = init.body instanceof URLSearchParams ? Object.fromEntries(init.body) : JSON.parse(init.body ?? "{}");
  return reply(moomoo.signin(url.pathname, fields) ?? [404, {}]);
};
