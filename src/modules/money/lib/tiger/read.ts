import { addDays, dayIn } from "@/lib/days";
import { convert, type Rates } from "@/modules/money/lib/fx";
import type { Flow, Position, Statement, Trade } from "@/modules/money/lib/statement";
import { TokenRefused, type Method } from "@/modules/money/lib/tiger/api";
import { TigerError, TigerSignedOut } from "@/modules/money/lib/tiger/signin";

// Turns Tiger's answers into the statement every broker is stored as.

/** Asks Tiger something with a token that works. */
export type Ask = (method: Method, about: Record<string, unknown>) => Promise<unknown>;
type Row = Record<string, unknown>;

const YEAR = 365;
/** Tiger answers for 90 days of orders at a time. */
const WINDOW = 89;
const PAGE = 100;
const MOST_PAGES = 20;

const row = (v: unknown): Row => (v && typeof v === "object" && !Array.isArray(v) ? (v as Row) : {});
const rows = (v: unknown): Row[] => (Array.isArray(v) ? v : Array.isArray(row(v).items) ? (row(v).items as unknown[]) : []).map(row);
const num = (v: unknown) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};
const text = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
/** Tiger counts part shares in whole numbers and says where the point goes. */
const scaled = (v: unknown, scale: unknown) => {
  const n = num(v);
  return n === null ? null : n / 10 ** (num(scale) ?? 0);
};
/** Offshore and onshore yuan are one currency as far as the exchange rates here go. */
const currencyOf = (v: unknown) => {
  const c = text(v).toUpperCase();
  return c === "CNH" ? "CNY" : c;
};

const ZONES: Record<string, string> = {
  USD: "America/New_York",
  HKD: "Asia/Hong_Kong",
  SGD: "Asia/Singapore",
  CNY: "Asia/Shanghai",
  AUD: "Australia/Sydney",
};
const zoneOf = (currency: string) => ZONES[currency] ?? ZONES.USD;

/** The last day this currency's market opened. A price asked for before then is yesterday's. */
export function marketDay(currency: string, now = new Date()): string {
  const zone = zoneOf(currency);
  let day = dayIn(zone, new Date(now.getTime() - 9 * 3_600_000));
  while ([0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay())) day = addDays(day, -1);
  return day;
}

/** The day of a moment Tiger gives in milliseconds, or of a date it writes out. */
function dayOf(v: unknown, zone: string): string | null {
  const written = /^\d{4}-\d{2}-\d{2}/.exec(text(v))?.[0];
  if (written) return written;
  const ms = num(v);
  return ms && ms > 1e11 ? dayIn(zone, new Date(ms)) : null;
}

export async function listAccounts(ask: Ask): Promise<string[]> {
  const found = rows(await ask("accounts", {})).filter(
    (a) => text(a.account) && text(a.accountType).toUpperCase() !== "PAPER" && !/^(closed|rejected|abandoned)$/i.test(text(a.status)),
  );
  if (!found.length) throw new TigerError("Tiger didn't list any account of yours. Practice accounts are left out.");
  return found.map((a) => text(a.account));
}

/**
 * One account. Its worth and what it holds have to arrive; anything else that
 * doesn't is named in `missing`, and the rest is still kept.
 */
export async function readAccount(
  ask: Ask,
  account: string,
  { rates, first, now = new Date() }: { rates: Rates; first: boolean; now?: Date },
): Promise<{ statement: Statement; missing: string[]; faults: unknown[] }> {
  const missing: string[] = [];
  const faults: unknown[] = [];
  /** `part` is what to call it when it matters that it's gone. */
  const orElse = async <T>(part: string | null, other: T, work: () => Promise<T>): Promise<T> => {
    try {
      return await work();
    } catch (err) {
      if (err instanceof TokenRefused || err instanceof TigerSignedOut) throw err;
      faults.push(err);
      if (part) missing.push(part);
      return other;
    }
  };

  const { currency, value } = worth(await ask("prime_assets", { account, consolidated: true, lang: "en_US" }), rates);
  const today = marketDay("USD", now);

  const kinds = [
    await ask("positions", { account, sec_type: "STK", currency: "ALL", market: "ALL", lang: "en_US" }),
    // Refused to anyone who has never held one, which isn't worth a mention.
    await orElse(null, [], () => ask("positions", { account, sec_type: "FUND", currency: "ALL", market: "ALL", lang: "en_US" })),
    await orElse(null, [], () => ask("positions", { account, sec_type: "OPT", currency: "ALL", market: "ALL", lang: "en_US" })),
  ];
  const positions: Position[] = [];
  for (const p of kinds.flatMap(rows)) {
    const read = position(p, currency, rates, now);
    if (read === "no rate") missing.push(`${text(p.symbol)}, because there's no exchange rate for ${currencyOf(p.currency)}`);
    else if (read) positions.push(read);
  }

  const since = addDays(today, -YEAR);
  const history = await orElse("your account's past value", { values: [], flows: [] }, async () =>
    readHistory(await ask("analytics_asset", { account, seg_type: "ALL", currency, start_date: since, end_date: today, lang: "en_US" })),
  );
  const bought = await orElse("your trades", [], () => readTrades(ask, account, first ? YEAR : WINDOW, now));
  const paid = await orElse("your dividends", [], () => readPayments(ask, account, { since, today, currency, rates, positions }));

  return {
    statement: {
      accountId: account,
      currency,
      values: [...history.values.filter((v) => v.day < today), { day: today, value }],
      positions,
      trades: bought,
      flows: [...history.flows, ...paid],
    },
    missing,
    faults,
  };
}

/** What the whole account is worth. Parts that Tiger already added together are counted once. */
function worth(data: unknown, rates: Rates): { currency: string; value: number } {
  const parts = rows(row(data).segments);
  const main = parts.find((s) => text(s.category) === "S") ?? parts[0];
  const currency = currencyOf(main?.currency);
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error("Tiger's prime_assets has no currency");
  const counted = new Set<string>();
  let value = 0;
  for (const part of parts) {
    const category = text(part.category);
    const worth = num(part.netLiquidation);
    if (worth === null || counted.has(category)) continue;
    const joined = Array.isArray(part.consolidatedSegTypes) ? part.consolidatedSegTypes.map(text) : [];
    for (const c of [category, ...joined]) counted.add(c);
    value += convert(worth, currencyOf(part.currency) || currency, currency, rates) ?? 0;
  }
  return { currency, value };
}

function position(p: Row, accountCurrency: string, rates: Rates, now: Date): Position | "no rate" | null {
  const quantity = num(p.positionQty) ?? scaled(p.position ?? p.quantity, p.positionScale);
  const price = num(p.latestPrice) ?? num(p.marketPrice);
  const externalId = text(p.contractId) || text(p.identifier) || text(p.symbol);
  const currency = currencyOf(p.currency);
  if (!quantity || price === null || !externalId || !currency) return null;
  const multiplier = num(p.multiplier) || 1;
  const each = num(p.averageCost);
  const fxToAccount = convert(1, currency, accountCurrency, rates);
  if (fxToAccount === null) return "no rate";
  return {
    externalId,
    symbol: (text(p.secType) === "OPT" && text(p.identifier)) || text(p.symbol) || externalId,
    name: text(p.name) || text(p.symbol) || externalId,
    currency,
    quantity,
    price,
    value: num(p.marketValue) ?? quantity * price * multiplier,
    // Free shares cost nothing, but Tiger also sends 0 when it doesn't know.
    cost: each ? each * quantity * multiplier : null,
    fxToAccount,
    day: marketDay(currency, now),
  };
}

function readHistory(data: unknown): { values: Statement["values"]; flows: Flow[] } {
  const values: Statement["values"] = [];
  const flows: Flow[] = [];
  for (const d of rows(row(data).history)) {
    const day = dayOf(d.date, "Asia/Singapore");
    const value = num(d.asset);
    if (!day) continue;
    if (value !== null) values.push({ day, value });
    const added = Math.abs(num(d.deposit) ?? 0) - Math.abs(num(d.withdrawal) ?? 0);
    if (added) {
      flows.push({ externalId: `deposit:${day}`, day, kind: "deposit", amount: added, description: added > 0 ? "Deposit" : "Withdrawal" });
    }
  }
  // Days before the account was opened come as zero.
  const start = values.findIndex((v) => v.value !== 0);
  return { values: start < 0 ? [] : values.slice(start), flows };
}

async function readTrades(ask: Ask, account: string, days: number, now: Date): Promise<Trade[]> {
  const found: Trade[] = [];
  const day = 86_400_000;
  // Newest first. A window with more orders than fit is asked for again in halves.
  const windows: [number, number][] = [];
  for (let end = now.getTime(); end > now.getTime() - days * day; end -= WINDOW * day) {
    windows.unshift([Math.max(end - WINDOW * day, now.getTime() - days * day), end]);
  }
  for (let asked = 0; windows.length && asked < 60; asked++) {
    const [from, to] = windows.pop()!;
    const page = rows(await ask("filled_orders", { account, market: "ALL", start_date: from, end_date: to, limit: PAGE, lang: "en_US" }));
    if (page.length >= PAGE && to - from > day) {
      const middle = Math.floor((from + to) / 2);
      windows.push([from, middle], [middle, to]);
      continue;
    }
    for (const o of page) {
      const trade = readTrade(o);
      if (trade) found.push(trade);
    }
  }
  return found;
}

function readTrade(o: Row): Trade | null {
  const externalId = text(o.id) || text(o.orderId);
  const quantity = scaled(o.filledQuantity ?? o.filled, o.filledQuantityScale);
  const price = num(o.avgFillPrice);
  const currency = currencyOf(o.currency);
  const kind = text(o.secType).toUpperCase();
  const day = dayOf(o.latestTime ?? o.updateTime ?? o.openTime, zoneOf(currency));
  // Changing money isn't an investment.
  if (!externalId || !quantity || !price || !day || !currency || kind === "CASH" || kind === "FOREX") return null;
  return {
    externalId,
    day,
    symbol: (kind === "OPT" && text(o.identifier)) || text(o.symbol) || "?",
    name: text(o.name) || text(o.symbol),
    side: text(o.action).toUpperCase().startsWith("SELL") ? "sell" : "buy",
    quantity: Math.abs(quantity),
    price,
    fee: Math.abs(num(o.commission) ?? 0) + Math.abs(num(o.gst) ?? 0),
    currency,
  };
}

async function readPayments(
  ask: Ask,
  account: string,
  { since, today, currency, rates, positions }: { since: string; today: string; currency: string; rates: Rates; positions: Position[] },
): Promise<Flow[]> {
  const found: Flow[] = [];
  for (let page = 0; page < MOST_PAGES; page++) {
    const data = await ask("fund_details", {
      account,
      seg_types: ["SEC"],
      fund_type: "CORPORATE_ACTION",
      start: page * PAGE,
      limit: PAGE,
      start_date: since,
      end_date: today,
      lang: "en_US",
    });
    const items = rows(data);
    for (const item of items) {
      const flow = readPayment(item, currency, rates, positions);
      if (flow) found.push(flow);
    }
    if (items.length < PAGE) break;
  }
  return found;
}

function readPayment(item: Row, currency: string, rates: Rates, positions: Position[]): Flow | null {
  const said = [item.type, item.desc].map(text).filter(Boolean).join(" ");
  const kind = /tax|withh/i.test(said) ? "tax" : /dividend|distribution/i.test(said) ? "dividend" : null;
  const amount = num(item.amount);
  const day = dayOf(item.businessDate ?? item.updatedAt, "Asia/Singapore");
  const id = text(item.id);
  const inAccount = amount === null ? null : convert(amount, currencyOf(item.currency) || currency, currency, rates);
  if (!kind || !id || !day || !inAccount) return null;
  // The holding's own screen finds its payments by the symbol in front.
  const about = text(item.symbol) || text(item.contractName);
  const symbol = positions.find((p) => p.symbol === about || p.name === about)?.symbol ?? about;
  return { externalId: `fund:${id}`, day, kind, amount: inAccount, description: symbol ? `${symbol} (${said})` : said };
}
