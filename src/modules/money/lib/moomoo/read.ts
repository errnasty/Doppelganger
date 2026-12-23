import { createHash } from "node:crypto";
import { addDays, dayIn, daysBetween, isDay } from "@/lib/days";
import { count } from "@/lib/ui/count";
import { BrokerError, currencyOf, gather, marketDay, num, row, text, zoneOf, type Row } from "@/modules/money/lib/answers";
import type { FlowKind } from "@/modules/money/db/schema";
import { convert, type Rates } from "@/modules/money/lib/fx";
import type { Path } from "@/modules/money/lib/moomoo/api";
import type { Found } from "@/modules/money/lib/signins";
import type { Flow, Position, Trade } from "@/modules/money/lib/statement";

// Turns moomoo's answers into the statement every broker is stored as.

/** Asks moomoo something with a token that works. */
export type Ask = (path: Path, about?: Record<string, string | number>) => Promise<unknown>;
export type Account = { id: string; ending: string; currency: string; markets: string[] };

const YEAR = 365;
/** moomoo answers for 90 days of orders at a time. */
const WINDOW = 89;
const MOST_PAGES = 25;
const DAY = 86_400_000;
/** moomoo counts trading time in millionths of a second. */
const micro = (ms: number) => Math.round(ms) * 1000;

const rows = (v: unknown): Row[] => (Array.isArray(v) ? v.map(row) : []);

/** Which currency each moomoo company reports in. The others use US dollars. */
const HOME: Record<string, string> = { FUTUSG: "SGD", FUTUSECURITIES: "HKD", FUTUMY: "MYR", FUTUAU: "AUD", FUTUJP: "JPY" };
/** The stock markets among the numbers moomoo gives them, by the name it wants back. */
const MARKETS: Record<string, string> = { 1: "HK", 2: "US", 4: "HKCC", 6: "SG", 8: "AU", 11: "MY", 12: "CA", 15: "JP", 18: "KR" };
const CASH: Record<string, string> = { hk: "HKD", us: "USD", jp: "JPY", cn: "CNY", sg: "SGD", kr: "KRW", my: "MYR", au: "AUD" };

export async function listAccounts(ask: Ask): Promise<Account[]> {
  const found = rows(row(await ask("/authorized_trd_accs")).accounts).filter((a) => text(a.account_id_str));
  if (!found.length) throw new BrokerError("moomoo didn't list any account. Connect again and pick your account on its page.");
  return found.map((a) => ({
    // The number beside it is too long for JavaScript to count.
    id: text(a.account_id_str),
    ending: (text(a.univs_account_card_number) || text(a.account_card_number) || text(a.account_id_str)).slice(-4),
    currency: HOME[text(a.security_firm)] ?? "USD",
    markets: (Array.isArray(a.enable_market) ? a.enable_market : []).flatMap((m) => MARKETS[String(m)] ?? []),
  }));
}

/**
 * One account. Its worth and what it holds have to arrive; anything else that
 * doesn't is named in `missing`, and the rest is still kept.
 */
export async function readAccount(
  ask: Ask,
  account: Account,
  { rates, lastSync, now = new Date() }: { rates: Rates; lastSync: Date | null; now?: Date },
): Promise<Found & { empty: boolean; unread: string[] }> {
  const { missing, faults, orElse } = gather();
  const { id, currency } = account;
  const today = marketDay("USD", now);

  const funds = row(await ask(`/${id}/funds`, { currency }));
  const value = num(funds.total_assets);
  if (value === null) throw new Error("moomoo's funds has no total");

  const positions: Position[] = [];
  for (const p of rows(await ask(`/${id}/positions`))) {
    const read = position(p, currency, rates, now);
    if (read === "no rate") missing.push(`${symbolOf(p.code)}, because there's no exchange rate for ${currencyOf(p.currency)}`);
    // The same share can be held in two parts, such as one of them on margin.
    else if (read) positions.push(positions.some((q) => q.externalId === read.externalId) ? { ...read, externalId: `${read.externalId}:${positions.length}` } : read);
  }

  const trades = await orElse("your trades", [], () => readTrades(ask, account, lastSync ? WINDOW : YEAR, now));

  // Cash records overlap by a week, in case one is written late.
  const since = lastSync ? addDays(dayIn("UTC", lastSync), -7) : addDays(today, -YEAR);
  const paid = await orElse("your dividends and deposits", { flows: [], unknown: 0, unread: [] }, async () => {
    const records = await readRecords(ask, id, since, now);
    return readFlows(records, { funds, positions, trades, currency, rates });
  });
  // Before the first update there is no gain that a deposit could spoil.
  if (paid.unknown && lastSync) missing.push(`the currency of ${count(paid.unknown, "payment")} in or out`);

  return {
    statement: { accountId: id, ending: account.ending, currency, values: [{ day: today, value }], positions, trades, flows: paid.flows },
    missing,
    faults,
    empty: !value && !positions.length && !trades.length,
    unread: paid.unread,
  };
}

/** "US.AAPL" is AAPL. */
const symbolOf = (code: unknown) => text(code).replace(/^[A-Z]+\./, "");

function position(p: Row, accountCurrency: string, rates: Rates, now: Date): Position | "no rate" | null {
  const externalId = text(p.code);
  const [held, price, worth] = [num(p.qty), num(p.nominal_price), num(p.market_val)];
  const currency = currencyOf(p.currency);
  if (!held || price === null || !externalId || !currency) return null;
  const sign = text(p.position_side).toUpperCase() === "SHORT" ? -1 : 1;
  const fxToAccount = convert(1, currency, accountCurrency, rates);
  if (fxToAccount === null) return "no rate";
  const quantity = sign * Math.abs(held);
  const value = sign * Math.abs(worth ?? held * price);
  return {
    externalId,
    symbol: symbolOf(externalId),
    name: text(p.stock_name) || symbolOf(externalId),
    currency,
    quantity,
    price,
    value,
    cost: costOf(p, value, quantity * price),
    fxToAccount,
    day: marketDay(currency, now),
  };
}

/**
 * What the shares held now cost. moomoo's own cost price is "diluted": profit
 * already taken on earlier sales lowers it. Its unrealized gain isn't, so the
 * cost is worked out from that, as long as its three gains add up.
 */
function costOf(p: Row, value: number, plain: number): number | null {
  const [open, taken, both] = [num(p.unrealized_pl), num(p.realized_pl), num(p.pl_val)];
  if (open !== null && taken !== null && both !== null && Math.abs(open + taken - both) <= Math.max(0.05, Math.abs(value) * 0.001)) {
    return value - open;
  }
  const each = num(p.cost_price);
  if (p.cost_price_valid !== true || !each || each < 0 || taken) return null;
  // An option counts for 100 shares, which only shows in its value.
  return each * num(p.qty)! * (plain ? value / plain : 1);
}

async function readTrades(ask: Ask, account: Account, days: number, now: Date): Promise<Trade[]> {
  const found: Trade[] = [];
  const first = now.getTime() - days * DAY;
  for (const market of account.markets) {
    for (let end = now.getTime(); end > first; end -= WINDOW * DAY) {
      const about = { trd_market: market, start: micro(Math.max(end - WINDOW * DAY, first)), end: micro(end), page_size: 100 };
      for (const order of await everyPage(ask, `/${account.id}/orders_history`, about, "orders")) {
        const trade = readTrade(order);
        if (trade) found.push(trade);
      }
    }
  }
  return found;
}

/** `most` pages at most: moomoo lists the newest first, so what's left out is the oldest. */
async function everyPage(ask: Ask, path: Path, about: Record<string, string | number>, part: string, most = MOST_PAGES): Promise<Row[]> {
  const found: Row[] = [];
  let flag = "";
  for (let page = 0; page < most; page++) {
    const data = row(await ask(path, flag ? { ...about, page_flag: flag } : about));
    found.push(...rows(data[part]));
    const next = text(data.page_flag);
    if (data.completed !== false || !next || next === flag) break;
    flag = next;
  }
  return found;
}

function readTrade(o: Row): Trade | null {
  const externalId = text(o.order_id);
  const [quantity, price] = [num(o.dealt_qty), num(o.dealt_avg_price)];
  const currency = currencyOf(o.currency);
  const at = num(o.updated_time) ?? num(o.create_time);
  // Changing money isn't an investment, and neither is a bet on an event.
  if (!externalId || !quantity || !price || !at || !currency || /^(FOREX|EVENT_CONTRACT)$/.test(text(o.security_type))) return null;
  return {
    externalId,
    day: dayIn(zoneOf(currency), new Date(at / 1000)),
    symbol: symbolOf(o.code) || "?",
    name: text(o.stock_name) || symbolOf(o.code),
    side: text(o.side).toUpperCase().startsWith("SELL") ? "sell" : "buy",
    quantity: Math.abs(quantity),
    price,
    // moomoo only tells the fee one order at a time, so it's left out.
    fee: 0,
    currency,
  };
}

type CashRecord = { id: string; day: string; name: string; symbol: string; amount: number; balance: number | null };

/** What moved the cash, newest first. */
async function readRecords(ask: Ask, account: string, since: string, now: Date): Promise<CashRecord[]> {
  const about = { begin_time: micro(Date.parse(`${since}T00:00:00Z`)), end_time: micro(now.getTime()), page_size: 20 };
  const tomorrow = addDays(dayIn("UTC", now), 1);
  return (await everyPage(ask, `/${account}/cash_logs`, about, "cash_logs")).flatMap((r) => {
    const [name, at, symbol] = [text(r.transaction_name), text(r.created_time), text(r.symbol)];
    const [amount, balance] = [num(r.cash_change), num(r.balance)];
    const day = recordDay(at, since, tomorrow);
    if (!name || !day || !amount) return [];
    // moomoo gives these no number of their own.
    const id = createHash("sha256").update([at, name, symbol, amount, balance].join("|")).digest("base64url").slice(0, 22);
    return [{ id: `cash:${id}`, day, name, symbol: symbolOf(symbol), amount, balance }];
  });
}

/** "03/01/2024 10:30:00" puts the month first. The other way round counts only when that can't be the day asked for. */
function recordDay(at: string, from: string, to: string): string | null {
  const written = /^\d{4}-\d{2}-\d{2}/.exec(at)?.[0];
  if (written) return written;
  const [, a, b, year] = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(at) ?? [];
  return [`${year}-${a}-${b}`, `${year}-${b}-${a}`].find((d) => isDay(d) && daysBetween(from, d) >= 0 && daysBetween(d, to) >= 0) ?? null;
}

/** Null for what isn't money in, money out or income. */
function kindOf(name: string): FlowKind | null | undefined {
  if (/\b(buy|sell|exchange|conver\w+|subscri\w+|redem\w+)\b/i.test(name)) return null;
  if (/\btax|withh?olding/i.test(name)) return "tax";
  if (/dividend|distribution/i.test(name)) return "dividend";
  if (/interest/i.test(name)) return "interest";
  if (/\bfees?\b|charge|commission/i.test(name)) return "fee";
  if (/deposit|withdraw|transfer/i.test(name)) return "deposit";
}

function readFlows(
  records: CashRecord[],
  { funds, positions, trades, currency, rates }: { funds: Row; positions: Position[]; trades: Trade[]; currency: string; rates: Rates },
) {
  const flows: Flow[] = [];
  const unread = new Set<string>();
  let unknown = 0;
  const currencies = currenciesOf(records, funds, [...positions, ...trades]);
  records.forEach((r, i) => {
    const kind = kindOf(r.name);
    if (kind === undefined) unread.add(r.name.replace(/\d+/g, "#").slice(0, 40));
    if (!kind) return;
    const amount = currencies[i] ? convert(r.amount, currencies[i], currency, rates) : null;
    if (amount === null) unknown++;
    // The holding's own screen finds its payments by the symbol in front.
    else flows.push({ externalId: r.id, day: r.day, kind, amount, description: r.symbol ? `${r.symbol} (${r.name})` : r.name });
  });
  return { flows, unknown, unread: [...unread] };
}

/**
 * moomoo doesn't say which currency a cash record is in, only the balance it
 * left. The newest one in each currency left what that currency holds now, the
 * one before it left what the newest began with, and so on back. A share's own
 * currency settles it where there is one. Null where nothing does.
 */
function currenciesOf(records: CashRecord[], funds: Row, known: { symbol: string; currency: string }[]): (string | null)[] {
  const left = new Map<string, number>();
  for (const [prefix, currency] of Object.entries(CASH)) {
    const held = num(funds[`${prefix}_cash`]);
    if (held !== null) left.set(currency, held);
  }
  const bySymbol = Map.groupBy(known, (k) => k.symbol);
  return records.map(({ symbol, amount, balance }) => {
    const fits = [...left].filter(([, held]) => balance !== null && Math.abs(held - balance) < 0.005).map(([c]) => c);
    const traded = new Set(bySymbol.get(symbol)?.map((k) => k.currency));
    const currency = traded.size === 1 ? [...traded][0] : fits.length === 1 ? fits[0] : null;
    if (currency && balance !== null) left.set(currency, balance - amount);
    return currency;
  });
}
