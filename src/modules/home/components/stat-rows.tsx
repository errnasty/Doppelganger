import { Text } from "@astryxdesign/core/Text";
import { Link } from "@astryxdesign/core/Link";
import { Meter } from "@/components/meter";

export const STATS = [
  { id: "strength", label: "Strength", href: "/body/stats/strength", colour: "var(--color-stat-strength)" },
  { id: "stamina", label: "Stamina", href: "/body/stats/stamina", colour: "var(--color-stat-stamina)" },
  { id: "knowledge", label: "Knowledge", href: "/study", colour: "var(--color-stat-knowledge)" },
] as const;

export type StatRow = {
  id: (typeof STATS)[number]["id"];
  value: number | null;
  /** Last week's number, when there was one. */
  before: number | null;
  /** Said instead of a number, e.g. "Calibrating · 4 of 6 weeks". */
  note: string;
  coverage: number;
};

export const change = (value: number, before: number | null) =>
  before === null || value === before ? null : `${value > before ? "+" : "−"}${Math.abs(value - before)}`;

export function StatRows({ rows }: { rows: StatRow[] }) {
  return (
    <ul className="grid gap-5 md:grid-cols-3 md:gap-6">
      {rows.map((r) => {
        const { label, href, colour } = STATS.find((s) => s.id === r.id)!;
        const moved = r.value === null ? null : change(r.value, r.before);
        return (
          <li key={r.id} className="relative flex flex-col gap-1.5">
            <div className="flex min-h-7 items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: colour }} />
                {/* The link covers the row, so all of it can be tapped. */}
                <Link href={href} color="inherit" className="font-semibold after:absolute after:inset-0">
                  {label}
                </Link>
              </span>
              {r.value !== null && (
                <span className="flex items-baseline gap-2">
                  {moved && <Text color="secondary">{moved} this week</Text>}
                  <Text type="large" weight="semibold" hasTabularNumbers>
                    {r.value}
                  </Text>
                </span>
              )}
            </div>
            <Meter
              label={r.value === null ? `${label} calibration` : `${label}: ${r.value} of 100`}
              value={r.value ?? r.coverage * 100}
              colour={r.value === null ? "hsl(var(--muted-foreground) / 0.4)" : colour}
            />
            {r.value === null && (
              <Text type="supporting" color="secondary">
                {r.note}
              </Text>
            )}
          </li>
        );
      })}
    </ul>
  );
}
