import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { CountUp } from "./opening";

export const STATS = [
  { id: "strength", label: "Strength", href: "/body/stats/strength", colour: "var(--color-stat-strength)" },
  { id: "stamina", label: "Stamina", href: "/body/stats/stamina", colour: "var(--color-stat-stamina)" },
  { id: "knowledge", label: "Knowledge", href: "/study", colour: "var(--color-stat-knowledge)" },
] as const;

export type StatRow = {
  id: (typeof STATS)[number]["id"];
  value: number | null;
  /** The number it had when the outline was drawn, when there was one. */
  before: number | null;
  /** Where it stands in the world, e.g. "Top 12%". */
  top?: string | null;
  /** Said instead of a number, e.g. "4 of 6 weeks". */
  note: string;
};

export const change = (value: number, before: number | null) =>
  before === null || value === before ? null : `${value > before ? "+" : "−"}${Math.abs(value - before)}`;

/** One stat alone draws no outline. */
export const hasOutline = (rows: StatRow[]) => rows.filter((r) => r.before !== null).length > 1;

/** The numbers behind the chart, side by side. Each opens what it is made of. */
export function StatNumbers({ rows, days }: { rows: StatRow[]; days: number }) {
  const outlined = hasOutline(rows);
  return (
    <ul className="grid grid-cols-[repeat(auto-fit,minmax(6rem,1fr))] gap-x-3 gap-y-2.5 lg:gap-y-2">
      {rows.map((r) => {
        const { label, href, colour } = STATS.find((s) => s.id === r.id)!;
        const moved = r.value !== null && change(r.value, r.before);
        return (
          // Close lines on a phone: beside the chart, taller numbers would push the rest of Home down.
          <li key={r.id} className="relative flex flex-col">
            {/* The link covers the column, so all of it can be tapped. */}
            <span className="flex items-center gap-1.5 max-lg:[&_*]:!leading-tight">
              <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: colour }} />
              <Link href={href} color="inherit" className="after:absolute after:inset-0">
                {label}
              </Link>
            </span>
            <span className="editorial-display text-2xl leading-tight max-lg:!leading-none lg:text-[2rem]">
              {r.value === null ? (
                <span className="text-muted-foreground">
                  <span aria-hidden>–</span>
                  <span className="sr-only">No number yet</span>
                </span>
              ) : (
                <CountUp value={r.value} />
              )}
              {/* On the same line, so that it takes no room from what is below. */}
              {r.value !== null && r.top && <span className="ml-2 whitespace-nowrap text-xs text-muted-foreground [font-family:var(--app-font-ui)]">{r.top}</span>}
            </span>
            <Text type="supporting" color="secondary" className="max-lg:!leading-tight">
              {r.value === null
                ? r.note
                : moved
                  ? `${moved} in ${days} days`
                  : r.before === null
                    ? "of 100"
                    : `Same as ${days} days ago`}
              {/* A phone has no room for the chart's key, so the outline's line is explained here. */}
              {outlined && r.value !== null && r.before !== null && (
                <span aria-hidden className="ml-1.5 inline-block w-4 border-t-2 border-dashed border-muted-foreground align-middle lg:hidden" />
              )}
            </Text>
          </li>
        );
      })}
    </ul>
  );
}
