import { daysBetween } from "@/lib/days";
import type { StatementRow } from "./read";

/** A transaction already in the account that didn't come from a file. */
export type Held = {
  id: string;
  day: string;
  amount: number;
  originalAmount: number | null;
  originalCurrency: string | null;
  merchant: string;
  source: "manual" | "email" | "file" | "transfer";
};

/** A bank's alert is right about the day, give or take midnight. A person may not be. */
const DAYS_OFF = { email: 1, manual: 3, transfer: 3, file: 0 } as const;

/** A payment about to be booked from an alert, next to what the account holds. */
export type Incoming = {
  day: string;
  amount: number;
  /** What was charged abroad. The amount is then an estimate, and no use to compare. */
  original: { amount: number; currency: string } | null;
  merchant: string;
  /** Alerts of one kind share a subject. */
  subject: string;
};

/**
 * The payment an alert is about, when it seems to be here already. `sure` is
 * safe to act on; otherwise its owner has to say. Two alerts of the same kind are
 * two payments, but a card's and a PayNow alert for one amount on one day may not be.
 */
export function twinOf(p: Incoming, held: (Held & { subject: string | null })[]): { id: string; sure: boolean } | null {
  const same = (h: Held) =>
    p.original
      ? h.originalCurrency === p.original.currency && h.originalAmount !== null && cents(h.originalAmount) === cents(p.original.amount)
      : cents(h.amount) === cents(p.amount);
  const found = held.filter(same).flatMap((h) => {
    const off = Math.abs(daysBetween(h.day, p.day));
    const named = h.merchant.toLowerCase() === p.merchant.toLowerCase();
    if (h.source === "email") return off === 0 && h.subject !== p.subject ? [{ id: h.id, off, sure: false }] : [];
    // Written down from the other account's side, so this is the bank's word on it.
    if (h.source === "transfer") return off <= 1 ? [{ id: h.id, off, sure: true }] : [];
    return off <= 1 ? [{ id: h.id, off, sure: off === 0 && (h.source === "manual" || named) }] : [];
  });
  found.sort((a, b) => Number(b.sure) - Number(a.sure) || a.off - b.off);
  return found[0] ? { id: found[0].id, sure: found[0].sure } : null;
}

const cents = (n: number) => Math.round(n * 100);

/**
 * Which rows of a file are already here, from an alert or typed in: the row's
 * place in the list to the transaction's ID. Each is used once, closest day
 * first, so two rides at the same price on two days stay two rides.
 */
export function alreadyHere(rows: StatementRow[], held: Held[]): Map<number, string> {
  const byAmount = new Map<string, Held[]>();
  const add = (key: string, h: Held) => byAmount.set(key, [...(byAmount.get(key) ?? []), h]);
  for (const h of held) {
    add(String(cents(h.amount)), h);
    // The alert's own amount is an estimate, but what was charged abroad is exact.
    if (h.originalAmount !== null) add(`${h.originalCurrency} ${cents(h.originalAmount)}`, h);
  }
  const pairs = rows.flatMap((row, i) => {
    const found = new Set(byAmount.get(String(cents(row.amount))));
    if (row.original) for (const h of byAmount.get(`${row.original.currency} ${cents(row.original.amount)}`) ?? []) found.add(h);
    return [...found].flatMap((h) => {
      const off = Math.abs(daysBetween(h.day, row.day));
      const other = h.merchant.toLowerCase() !== row.place.toLowerCase();
      return off <= DAYS_OFF[h.source] ? [{ i, id: h.id, off, other }] : [];
    });
  });
  pairs.sort((a, b) => a.off - b.off || Number(a.other) - Number(b.other));
  const taken = new Set<string>();
  const out = new Map<number, string>();
  for (const { i, id } of pairs) {
    if (out.has(i) || taken.has(id)) continue;
    out.set(i, id);
    taken.add(id);
  }
  return out;
}
