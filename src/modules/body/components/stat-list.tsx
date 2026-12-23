import { Card } from "@astryxdesign/core/Card";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { Meter } from "@/components/meter";
import { waitingFor, type BodyStats } from "@/lib/vitals/types";

export const STAT_COLOUR = {
  strength: "var(--color-stat-strength)",
  stamina: "var(--color-stat-stamina)",
} as const;

const STATS = [
  { name: "strength", label: "Strength" },
  { name: "stamina", label: "Stamina" },
] as const;

/** Both stats as bars, or how far their calibration has got. Never a doubtful score. */
export function StatList({ stats }: { stats: BodyStats }) {
  return (
    <Card padding={0}>
      <ul className="divide-y divide-border px-4 py-1">
        {STATS.map(({ name, label }) => {
          const stat = stats[name];
          const known = stat.trusted && stat.value !== null;
          return (
            <li key={name} className="relative grid min-h-11 grid-cols-[5rem_minmax(0,1fr)_2.25rem] items-center gap-x-3 py-2">
              <Link href={`/body/stats/${name}`} color="inherit" className="font-semibold after:absolute after:inset-0">
                {label}
              </Link>
              {known ? (
                <Meter thick label={`${label}: ${stat.value} of 100`} value={stat.value!} colour={STAT_COLOUR[name]} />
              ) : (
                <Meter
                  thick
                  label={`${label}: how much of what it needs is there`}
                  value={stat.coverage * 100}
                  colour="hsl(var(--muted-foreground) / 0.4)"
                />
              )}
              <span className="editorial-display text-right text-xl font-semibold leading-tight tabular-nums">{known ? stat.value : null}</span>
              {!known && (
                <Text type="supporting" color="secondary" className="col-span-2 col-start-2">
                  {waitingFor(stat.progress)}
                </Text>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
