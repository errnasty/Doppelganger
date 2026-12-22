import type { Category } from "@/modules/money/store";

const TITLES = { expense: "Spending", income: "Income", giving: "Giving", transfer: "Between accounts" } as const;

/** Categories for a Selector, grouped by what they mean. */
export function categoryOptions(categories: Category[]) {
  return (["expense", "giving", "income", "transfer"] as const)
    .map((kind) => ({
      type: "section" as const,
      title: TITLES[kind],
      options: categories.filter((c) => c.kind === kind).map((c) => ({ value: c.id, label: c.name })),
    }))
    .filter((s) => s.options.length > 0);
}
