import { addDays } from "@/lib/days";

// How a portfolio did and what it's made of, from what brokers report. Only
// sums, so each can be checked by itself.

export type DayAmount = { day: string; amount: number };
export type DayValue = { day: string; value: number };

/** Deposits this small against the account don't need to be looked for. */
const SMALL = 0.02;

/**
 * Money put in or taken out, on the day the account's value first shows it. A
 * broker can date a deposit a few days before or after that, which would look
 * like a loss and then a gain. What came before the first report is in it already.
 */
export function placeDeposits(reported: DayValue[], deposits: DayAmount[]): DayAmount[] {
  if (reported.length < 2) return [];
  const rest = reported.map((r, i) => (i ? r.value - reported[i - 1].value : 0));
  return [...deposits]
    .sort((a, b) => a.day.localeCompare(b.day))
    .flatMap(({ day, amount }) => {
      if (day <= reported[0].day) return [];
      const usual = reported.findIndex((r) => r.day >= day);
      const near = reported.flatMap((r, i) => (i && r.day >= addDays(day, -2) && r.day <= addDays(day, 5) ? [i] : []));
      const size = Math.abs(usual > 0 ? reported[usual - 1].value : reported.at(-1)!.value);
      const off = (i: number) => Math.abs(rest[i] - amount);
      const at = Math.abs(amount) < size * SMALL ? usual : near.reduce((a, b) => (a < 1 || off(b) < off(a) ? b : a), usual);
      // Not in the value yet.
      if (at < 1) return [];
      rest[at] -= amount;
      return [{ day: reported[at].day, amount }];
    });
}

export const byDay = (rows: DayAmount[]) => {
  const sums = new Map<string, number>();
  for (const r of rows) sums.set(r.day, (sums.get(r.day) ?? 0) + r.amount);
  return sums;
};

/**
 * The return up to each day as a share, leaving out what was put in or taken
 * out (time-weighted). Money put in counts from that morning, and money taken
 * out until that evening.
 */
export function returns(values: DayValue[], moved: ReadonlyMap<string, number>): DayValue[] {
  let level = 1;
  return values.map(({ day, value }, i) => {
    if (i) {
      const before = values[i - 1].value;
      const flow = moved.get(day) ?? 0;
      const start = before + Math.max(0, flow);
      if (start > 0) level *= Math.max(0, value - Math.min(0, flow)) / start;
    }
    return { day, value: level - 1 };
  });
}

export type Fall = { share: number; from: string; to: string };

/** The furthest it went down from a high point, or null when it never did. */
export function largestFall(points: DayValue[]): Fall | null {
  let high = points[0];
  let worst: Fall | null = null;
  for (const p of points) {
    if (p.value > high.value) high = p;
    const share = (1 + p.value) / (1 + high.value) - 1;
    if (share < (worst?.share ?? -1e-6)) worst = { share, from: high.day, to: p.day };
  }
  return worst;
}

/** What the same money, moved on the same days, would be worth in an index at these levels. */
export function inIndex(values: DayValue[], moved: ReadonlyMap<string, number>, levels: number[]): number {
  let units = values[0].value / levels[0];
  values.forEach(({ day }, i) => {
    if (i) units += (moved.get(day) ?? 0) / levels[i];
  });
  return units * levels.at(-1)!;
}

/** The level on each day, or on the last trading day before it. Null when the first day isn't known. */
export function levelsOn(days: string[], closes: [day: string, price: number][]): number[] | null {
  let i = -1;
  const out: number[] = [];
  for (const day of days) {
    while (i + 1 < closes.length && closes[i + 1][0] <= day) i++;
    if (i < 0) {
      // The first day may be the one the prices start on, give or take a weekend.
      if (!closes.length || closes[0][0] > addDays(day, 4)) return null;
      out.push(closes[0][1]);
    } else out.push(closes[i][1]);
  }
  // Prices that stopped long ago say nothing about now.
  return closes.length && days.length && closes.at(-1)![0] >= addDays(days.at(-1)!, -10) ? out : null;
}

export type SoldTrade = {
  id: string;
  accountId: string;
  day: string;
  symbol: string;
  name: string;
  currency: string;
  side: "buy" | "sell";
  quantity: number;
  price: number;
  fee: number;
  /** What the broker says a sale made. */
  realised: number | null;
};
export type Sale = { id: string; day: string; symbol: string; currency: string; quantity: number; price: number; gain: number | null };

/** "SPY   261218C00700000": one contract stands for many shares, so its price alone says too little. */
const isOption = (symbol: string) => /\d{6}[CP]\d{8}$/.test(symbol);
const same = (t: { accountId: string; symbol: string; currency: string }) => `${t.accountId}|${t.symbol}|${t.currency}`;
const inOrder = <T extends { day: string; side: string }>(rows: T[]) =>
  [...rows].sort((a, b) => a.day.localeCompare(b.day) || a.side.localeCompare(b.side));

/**
 * What each sale made: what the broker says, else against the average paid by
 * then, fees included. Null when the first purchase isn't known. Newest first.
 */
export function sales(trades: SoldTrade[]): Sale[] {
  const out: Sale[] = [];
  for (const own of Map.groupBy(trades, same).values()) {
    let held = 0;
    let cost = 0;
    let known = !isOption(own[0].symbol);
    for (const t of inOrder(own)) {
      if (t.side === "buy") {
        held += t.quantity;
        cost += t.quantity * t.price + t.fee;
        continue;
      }
      if (t.quantity > held + 1e-6) known = false;
      const paid = known ? (cost / held) * t.quantity : null;
      out.push({
        id: `${t.accountId}:${t.id}`,
        day: t.day,
        symbol: t.symbol,
        currency: t.currency,
        quantity: t.quantity,
        price: t.price,
        gain: t.realised ?? (paid === null ? null : t.quantity * t.price - t.fee - paid),
      });
      held = Math.max(0, held - t.quantity);
      cost -= paid ?? 0;
    }
  }
  return out.sort((a, b) => b.day.localeCompare(a.day));
}

/** Orders that filled in parts, as one purchase or sale a day at the average price. */
export function daily<T extends { day: string; symbol: string; currency: string; quantity: number; price: number }>(rows: T[]): T[] {
  return [...Map.groupBy(rows, (t) => `${t.day}|${t.symbol}|${t.currency}`).values()].map((some) => {
    const quantity = some.reduce((sum, t) => sum + t.quantity, 0);
    return { ...some[0], quantity, price: some.reduce((sum, t) => sum + t.quantity * t.price, 0) / quantity };
  });
}

/**
 * The average rate a holding was paid for at, from its purchases. Null when they
 * don't add up to what is held, or a rate is missing.
 */
export function rateWhenBought(
  trades: { day: string; side: "buy" | "sell"; quantity: number; price: number }[],
  quantity: number,
  rateOn: (day: string) => number | null,
): number | null {
  let [held, cost, paid] = [0, 0, 0];
  for (const t of inOrder(trades)) {
    if (t.side === "buy") {
      const rate = rateOn(t.day);
      if (rate === null) return null;
      held += t.quantity;
      cost += t.quantity * t.price;
      paid += t.quantity * t.price * rate;
    } else {
      if (t.quantity > held + 1e-6) return null;
      const left = held ? 1 - t.quantity / held : 0;
      [held, cost, paid] = [held * left, cost * left, paid * left];
    }
  }
  return cost > 0 && Math.abs(held - quantity) < 1e-6 ? paid / cost : null;
}

/** Each of the last twelve months, oldest first, with what fell in it. */
export function lastYear(rows: DayAmount[], today: string): { month: string; amount: number }[] {
  const now = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1;
  const months = Array.from({ length: 12 }, (_, i) => {
    const n = now - 11 + i;
    return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`;
  });
  return months.map((month) => ({ month, amount: rows.reduce((sum, r) => sum + (r.day.startsWith(month) ? r.amount : 0), 0) }));
}

/**
 * What holdings can be expected to pay in a year, if each pays again what it
 * paid in the last one, and the next that is due. `dividends` is per share.
 */
export function expectedDividends(
  held: { symbol: string; quantity: number; rate: number; dividends: [day: string, amount: number][] }[],
  today: string,
): { year: number; next: { symbol: string; month: string; amount: number } | null } {
  const from = addDays(today, -365);
  const due = held.flatMap((h) =>
    h.dividends.filter(([day]) => day > from && day <= today).map(([day, each]) => ({ symbol: h.symbol, day: addDays(day, 365), amount: each * h.quantity * h.rate })),
  );
  const next = due.reduce<(typeof due)[number] | null>((a, b) => (!a || b.day < a.day ? b : a), null);
  return {
    year: due.reduce((sum, d) => sum + d.amount, 0),
    next: next && { symbol: next.symbol, month: next.day.slice(0, 7), amount: next.amount },
  };
}

export type Priced = { id: string; symbol: string; day: string; price: number };
export type Mover = { id: string; symbol: string; day: string; change: number };

/** How far each holding's price moved between its last two reports, for those in the newest one. The most it moved first. */
export function movers(rows: Priced[]): Mover[] {
  const last = rows.reduce((max, r) => (r.day > max ? r.day : max), "");
  const byId = Map.groupBy([...rows].sort((a, b) => (a.day < b.day ? 1 : -1)), (r) => r.id);
  return [...byId]
    .flatMap(([id, [now, was]]) => (was?.price && now.day === last ? [{ id, symbol: now.symbol, day: last, change: now.price / was.price - 1 }] : []))
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
}

// -------------------------------------------------------------- allocation

export const TYPES = ["Shares", "Bonds", "Property", "Commodities", "Cash", "Other"] as const;
export type AssetType = (typeof TYPES)[number];
/** The ones a holding can be; cash is what is left over. */
export const HOLDING_TYPES = TYPES.filter((t) => t !== "Cash");

export type HoldingType = (typeof HOLDING_TYPES)[number];

export type Allocation = {
  /** Whole percentages that add up to 100, or none at all. */
  targets: Partial<Record<AssetType, number>>;
  /** Types the person set themselves, by `typeKey`. */
  types: Record<string, HoldingType>;
};
export const typeKey = (h: { symbol: string; currency: string }) => `${h.symbol}:${h.currency}`;

const WORDS: [AssetType, RegExp][] = [
  ["Commodities", /\b(gold|silver|platinum|commodit\w*|bullion|crude|oil fund)\b/i],
  ["Bonds", /\b(bonds?|treasur\w*|gilts?|t-?bills?|fixed income|aggregate|sgs)\b/i],
  ["Property", /\b(reits?|real estate|property|properties)\b/i],
];

/** A holding's type, going by its names and its sector. Most are shares. */
export function guessType(...said: (string | null | undefined)[]): AssetType {
  const text = said.filter(Boolean).join(" ");
  return WORDS.find(([, words]) => words.test(text))?.[0] ?? "Shares";
}

export type Part = { type: AssetType; currency: string; name: string; value: number };
export type Slice = { name: string; value: number; share: number; target?: number };

/** The parts added up by type, currency or holding, largest first. */
export function slices(parts: Part[], by: "type" | "currency" | "name", targets: Allocation["targets"] = {}): Slice[] {
  const total = parts.reduce((sum, p) => sum + p.value, 0);
  if (total <= 0) return [];
  const sums = new Map<string, number>();
  for (const p of parts) sums.set(p[by], (sums.get(p[by]) ?? 0) + p.value);
  const aims = by === "type" ? targets : {};
  // Something aimed for and not held yet still shows.
  for (const [name, target] of Object.entries(aims)) if (target && !sums.has(name)) sums.set(name, 0);
  const aimed = Object.values(aims).some(Boolean);
  return [...sums]
    .map(([name, value]) => ({ name, value, share: value / total, ...(aimed ? { target: aims[name as AssetType] ?? 0 } : {}) }))
    .sort((a, b) => b.value - a.value);
}
