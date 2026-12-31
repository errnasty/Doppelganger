import { cn } from "@/lib/utils";

export type Fact = {
  label: React.ReactNode;
  value: React.ReactNode;
  /** Colours the value by whether this is above or below zero. The sign is written too. */
  change?: number | null;
  strong?: boolean;
};

/** Green above zero and red below it. */
export const toneOf = (n: number | null | undefined) => (!n ? undefined : n > 0 ? "text-success" : "text-destructive");

/** A name and a figure on each row. */
export function Facts({ items }: { items: Fact[] }) {
  return (
    <dl className="divide-y divide-border">
      {items.map((f, i) => (
        <div key={i} className="flex items-baseline justify-between gap-3 py-2 first:pt-0 last:pb-0">
          <dt className="min-w-0 text-muted-foreground">{f.label}</dt>
          <dd className={cn("shrink-0 text-right tabular-nums", toneOf(f.change), f.strong && "font-semibold")}>{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}
