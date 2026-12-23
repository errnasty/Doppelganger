import { parseCsv } from "@/lib/csv";
import { isDay } from "@/lib/days";
import { cardIn, describe, hideCards, placeIn, purchaseDay, underneath } from "./places";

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

/** DBS's short code for a kind of entry that another bank writes out. */
const kindOf = (words: string) => (/\bsalary\b/i.test(words) ? "SAL" : /\binterest\b/i.test(words) ? "INT" : "");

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
    /** "Withdrawals (SGD)" says it for the whole file. */
    currency: h.map((c) => /\(([a-z]{3})\)$/.exec(c)?.[1].toUpperCase()).find(Boolean) ?? null,
  };
  const amounts = (at.debit >= 0 && at.credit >= 0) || at.amount >= 0;
  return at.date >= 0 && at.description >= 0 && amounts ? at : null;
}

type Columns = NonNullable<ReturnType<typeof readHeader>>;
type Entry = {
  cells: string[];
  /** The line under it: who was paid. */
  who?: string;
  /** The line under it: what was charged, in another currency. */
  abroad?: string;
};

/**
 * Joins the two lines OCBC gives one payment. An account's second line is only
 * a description, with the shop or person in it. A card's is for payments abroad:
 * the foreign amount comes first, and the money sits one column to the left.
 */
function joinLines(rows: string[][], { date, description, debit, credit }: Columns): Entry[] {
  const out: Entry[] = [];
  let above: Entry | null = null;
  for (const cells of rows) {
    const filled = cells.flatMap((c, i) => (c.trim() ? [i] : []));
    if (!filled.length) continue;
    if (above && filled.length === 1 && filled[0] === description) {
      above.who = [above.who, cells[description].trim()].filter(Boolean).join(" ");
      continue;
    }
    const dated = readDay(cells[date] ?? "") !== null;
    const split = debit > 0 && credit > 0;
    if (above && !dated && split && filled[0] === date && !above.cells[debit]?.trim() && !above.cells[credit]?.trim()) {
      const [paid, received] = [cells[debit - 1] ?? "", cells[credit - 1] ?? ""];
      if (readAmount(paid) !== null || readAmount(received) !== null) {
        above.cells = above.cells.with(debit, paid).with(credit, received);
        above.abroad = cells[date].trim();
        above = null;
        continue;
      }
    }
    const entry: Entry = { cells: Array.from({ length: Math.max(cells.length, debit + 1, credit + 1) }, (_, i) => cells[i] ?? "") };
    out.push(entry);
    above = dated ? entry : null;
  }
  return out;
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
 * the account, the cards and the real purchase date, and for OCBC, which gives
 * one payment two lines. Other banks' files work when they have a date, a
 * description, and money in and out told apart.
 */
export function readStatement(text: string): Statement {
  const table = parseCsv(text);
  let at: ReturnType<typeof readHeader> = null;
  const head = table.findIndex((row) => (at = readHeader(row)) !== null);
  if (head < 0 || !at) {
    throw new StatementError("This doesn't look like a bank's transaction history: no columns for date, description and amount.");
  }
  const columns: Columns = at;
  const { date, description, debit, credit, amount, code, status, refs } = columns;
  const top = readTop(table.slice(0, head));
  const out: Statement = {
    name: top.name,
    endings: [],
    currency: top.currency ?? columns.currency,
    balance: top.balance,
    rows: [],
    pending: 0,
    unread: 0,
  };
  const endings = new Set(top.ending ? [top.ending] : []);
  const split = debit >= 0 && credit >= 0;
  for (const { cells, who, abroad } of joinLines(table.slice(head + 1), columns)) {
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
    const under = who ? underneath(who) : null;
    if (under) {
      raw.code ||= kindOf(raw.description);
      raw.description = `${raw.description} ${under.text}`;
      raw.refs[0] = under.name;
    } else if (abroad) raw.refs[0] = raw.description;
    const card = cardIn(raw) ?? under?.card;
    if (card) endings.add(card);
    const [, currency, foreign] = /\b([A-Z]{3})\s?(\d[\d,]*\.\d{2})\b/.exec(abroad ?? "") ?? /\b([A-Z]{3})\s?(\d[\d,]*\.\d{2})$/.exec(raw.refs[1]) ?? [];
    const value = Math.round(moved * 100) / 100;
    out.rows.push({
      day: purchaseDay(raw, posted) ?? under?.day ?? posted,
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
