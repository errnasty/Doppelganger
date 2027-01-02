import { Card } from "@astryxdesign/core/Card";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { Meter } from "@/components/meter";

const STATS = {
  strength: { label: "Strength", colour: "var(--color-stat-strength)" },
  stamina: { label: "Stamina", colour: "var(--color-stat-stamina)" },
} as const;

/** Worked out by Home, which knows who to compare with. `note` is what one without a number waits for. */
export type StatLine = { id: string; value: number | null; note: string };

/** Both stats as bars. */
export function StatList({ stats }: { stats: StatLine[] }) {
  return (
    <Card padding={0}>
      <ul className="divide-y divide-border px-4 py-1">
        {stats.map(({ id, value, note }) => {
          const { label, colour } = STATS[id as keyof typeof STATS];
          return (
            <li key={id} className="relative grid min-h-11 grid-cols-[5rem_minmax(0,1fr)_2.25rem] items-center gap-x-3 py-2">
              <Link href={`/body/stats/${id}`} color="inherit" className="font-semibold after:absolute after:inset-0">
                {label}
              </Link>
              {value === null ? (
                <Text type="supporting" color="secondary" className="col-span-2">{note}</Text>
              ) : (
                <>
                  <Meter thick label={`${label}: ${value} of 100`} value={value} colour={colour} />
                  <span className="editorial-display text-right text-xl font-semibold leading-tight tabular-nums">{value}</span>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
