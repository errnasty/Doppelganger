import { parseCsv } from "@/lib/csv";
import { isDay } from "@/lib/days";
import { cardIn, describe, hideCards, placeIn, purchaseDay } from "./places";

/** One line of a bank's file. Negative is money out. */
export type StatementRow = {
  /** When it was paid: the bank's date is often days later for a card. */
  day: string;
  /** The bank's date. */
  posted: string;
  amount: number;
  /** What was charged, when that was in another currency. */
  original: { amount: number; currency: string } | null;
  /** The bank's own kind of entry, such as "SAL" for a salary. */
  code: string;
  description: string;
  place: string;
  /** The whole line with card numbers taken out: the same in every file that has it. */
  line: string;
};

export type Statement = {
  /** What the bank calls the account, without its number. */
  name: string | null;
  /** Last 4 digits of the account, then of each card that pays from it. */
  endings: string[];
  currency: string | null;
  balance: { day: string; amount: number } | null;
  rows: StatementRow[];
  /** Lines left out: not settled yet, or without a date or amount. */
  pending: number;
  unread: number;
};

/** Worded for the person who chose the file. */
export class StatementError extends Error {}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** "21 Dec 2026", "21-Dec-26", "21/12/2026" or "2026-12-21". Day before month, as Singapore's banks write it. */
export function readDay(text: string): string | null {
  const t = text.trim();
  const [, d, m, y] = /^(\d{1,2})[\s/-]([a-z]{3}|\d{1,2})[a-z]*[\s/-](\d{4}|\d{2})\b/i.exec(t) ?? [];
  const month = m && (/\d/.test(m) ? Number(m) : MONTHS.indexOf(m.toLowerCase()) + 1);
  const day = d
    ? `${y.length === 2 ? `20${y}` : y}-${String(month).padStart(2, "0")}-${d.padStart(2, "0")}`
    : t.slice(0, 10);
  return isDay(day) ? day : null;
}

/** "1,234.50", "SGD 12", "(12.00)" or "-12". Null when there is no number. */
export function readAmount(text: string): number | null {
  const digits = text.replace(/[^\d.]/g, "");
  if (!/\d/.test(digits)) return null;
  const n = Math.round(Number(digits) * 100) / 100;
  if (!Number.isFinite(n)) return null;
  return /^\s*\(.*\)\s*$|[-−]/.test(text) ? -n : n;
}

const find = (header: string[], ...names: RegExp[]) => {
  for (const name of names) {
    const i = header.findIndex((h) => name.test(h));
    if (i >= 0) return i;
  }
  return -1;
};

function readHeader(cells: string[]) {
  const h = cells.map((c) => c.trim().toLowerCase());
  const at = {
    date: find(h, /^transaction date$/, /^(trans(action)?\.? )?date$/, /date/),
    description: find(h, /^(transaction )?description$/, /description|details|particulars|narrative/),
    debit: find(h, /debit|withdrawal|money out|paid out/),
    credit: find(h, /credit|deposit|money in|paid in/),
    amount: find(h, /^(transaction )?amount/),
    code: find(h, /^transaction code$/),
    status: find(h, /status/),
    refs: [1, 2, 3].map((n) => h.indexOf(`transaction ref${n}`)),
  };
  const amounts = (at.debit >= 0 && at.credit >= 0) || at.amount >= 0;
  return at.date >= 0 && at.description >= 0 && amounts ? at : null;
}

/** The lines above the table: which account it is, and what it held. */
function readTop(rows: string[][]) {
  const top = { name: null as string | null, ending: null as string | null, currency: null as string | null };
  let asAt: string | null = null;
  const held: { available?: number; ledger?: number } = {};
  for (const [label = "", ...rest] of rows) {
    const value = rest.find((c) => c.trim())?.trim() ?? "";
    if (/details for/i.test(label)) {
      const [, name, number] = /^(.*?)\s*(\d[\d-]{6,}\d)$/.exec(value) ?? [];
      top.name = name || null;
      top.ending = number?.replace(/\D/g, "").slice(-4) ?? null;
    } else if (/as at/i.test(label)) asAt = readDay(value);
    else if (/balance/i.test(label)) {
      const [, currency] = /^([A-Z]{3})\b/.exec(value) ?? [];
      const amount = readAmount(value.replace(/^[A-Z]{3}\s*/, ""));
      top.currency ??= currency ?? null;
      if (amount !== null && /available/i.test(label)) held.available = amount;
      else if (amount !== null && /ledger/i.test(label)) held.ledger = amount;
    }
  }
  // Available, because it already counts payments the file doesn't list yet.
  const amount = held.available ?? held.ledger;
  return { ...top, balance: asAt && amount !== undefined ? { day: asAt, amount } : null };
}

/**
 * A bank's CSV of past transactions. Written for DBS and POSB, whose files name
 * the account, the cards and the real purchase date. Other banks' files work
 * when they have a date, a description, and money in and out told apart.
 */
export function readStatement(text: string): Statement {
  const table = parseCsv(text);
  let at: ReturnType<typeof readHeader> = null;
  const head = table.findIndex((row) => (at = readHeader(row)) !== null);
  if (head < 0 || !at) {
    throw new StatementError("This doesn't look like a bank's transaction history: no columns for date, description and amount.");
  }
  const { date, description, debit, credit, amount, code, status, refs }: NonNullable<ReturnType<typeof readHeader>> = at;
  const top = readTop(table.slice(0, head));
  const out: Statement = {
    name: top.name,
    endings: [],
    currency: top.currency,
    balance: top.balance,
    rows: [],
    pending: 0,
    unread: 0,
  };
  const endings = new Set(top.ending ? [top.ending] : []);
  const split = debit >= 0 && credit >= 0;
  for (const cells of table.slice(head + 1)) {
    if (!cells.some((c) => c.trim())) continue;
    const cell = (i: number) => (i >= 0 ? (cells[i] ?? "").trim() : "");
    const posted = readDay(cell(date));
    const paid = readAmount(cell(debit));
    const received = readAmount(cell(credit));
    const moved = split ? Math.abs(received ?? 0) - Math.abs(paid ?? 0) : readAmount(cell(amount));
    if (!posted || !moved) {
      out.unread++;
      continue;
    }
    if (/pending|processing/i.test(cell(status))) {
      out.pending++;
      continue;
    }
    const raw = { code: cell(code), description: cell(description), refs: refs.map(cell) as [string, string, string] };
    const card = cardIn(raw);
    if (card) endings.add(card);
    const [, currency, foreign] = /\b([A-Z]{3})\s?(\d[\d,]*\.\d{2})$/.exec(raw.refs[1]) ?? [];
    const value = Math.round(moved * 100) / 100;
    out.rows.push({
      day: purchaseDay(raw, posted) ?? posted,
      posted,
      amount: value,
      original: foreign ? { amount: Math.sign(value) * (readAmount(foreign) ?? 0), currency } : null,
      code: raw.code,
      description: describe(raw),
      place: placeIn(raw),
      line: hideCards(raw.description).replace(/\s+/g, " ").trim(),
    });
  }
  if (!split && out.rows.length > 1 && out.rows.every((r) => r.amount > 0)) {
    throw new StatementError("This file has one amount column and no minus signs, so money in and money out look the same.");
  }
  if (!out.rows.length) throw new StatementError("There are no settled transactions in this file.");
  out.endings = [...endings];
  return out;
}
