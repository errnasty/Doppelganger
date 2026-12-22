import type { Transaction } from "@/modules/money/store";

/** One place with several transactions waiting for the same answer. */
export type Place = {
  ids: string[];
  merchant: string;
  currency: string;
  total: number;
  from: string;
  to: string;
};
export type Review = { places: Place[]; singles: Transaction[]; more: number };

function placeOf(g: Pick<Transaction, "id" | "day" | "amount" | "currency" | "merchant">[]): Place {
  const days = g.map((t) => t.day).sort();
  return {
    ids: g.map((t) => t.id),
    merchant: g[0].merchant,
    currency: g[0].currency,
    total: Math.round(g.reduce((sum, t) => sum + t.amount, 0) * 100) / 100,
    from: days[0],
    to: days.at(-1)!,
  };
}

/**
 * Puts the same place together, busiest first, and leaves the rest one by one.
 * Money in and out stay apart, since they rarely share a category, and so does
 * an amount that was only estimated: it wants a look of its own.
 */
export function groupReview(waiting: Transaction[], most: number): Review {
  const groups = new Map<string, Transaction[]>();
  for (const t of waiting) {
    const estimated = t.source === "email" && t.originalAmount !== null;
    const alone = estimated || t.categoryId !== null;
    const key = alone ? t.id : [t.merchant.toLowerCase(), t.amount > 0, t.currency].join("|");
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  const all = [...groups.values()];
  const singles = all.filter((g) => g.length === 1).map(([t]) => t);
  const places = all
    .filter((g) => g.length > 1)
    .sort((a, b) => b.length - a.length)
    .map(placeOf);
  return { places, singles: singles.slice(0, most), more: Math.max(0, singles.length - most) };
}

export type FiledRow = Pick<Transaction, "id" | "day" | "amount" | "currency" | "merchant"> & { categoryId: string; category: string };
export type FiledCategory = { id: string; name: string; count: number; places: Place[] };

/** What the app filed: each category, busiest first, and the places in it. */
export function groupFiled(rows: FiledRow[]): FiledCategory[] {
  return [...Map.groupBy(rows, (r) => r.categoryId)]
    .map(([id, some]) => ({
      id,
      name: some[0].category,
      count: some.length,
      places: [...Map.groupBy(some, (r) => [r.merchant.toLowerCase(), r.amount > 0, r.currency].join("|")).values()]
        .map(placeOf)
        .sort((a, b) => b.ids.length - a.ids.length || a.merchant.localeCompare(b.merchant)),
    }))
    .sort((a, b) => b.count - a.count);
}
