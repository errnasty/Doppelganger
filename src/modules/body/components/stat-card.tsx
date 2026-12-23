import { ClickableCard } from "@astryxdesign/core/ClickableCard";
import { Text } from "@astryxdesign/core/Text";
import { Meter } from "@/components/meter";
import { waitingFor, type Stat } from "@/lib/vitals/types";

export const STAT_COLOUR = {
  strength: "var(--color-stat-strength)",
  stamina: "var(--color-stat-stamina)",
} as const;

/** A stat's number, or how far its calibration has got. Never a doubtful score. */
export function StatCard({ name, stat }: { name: "strength" | "stamina"; stat: Stat }) {
  const label = name === "strength" ? "Strength" : "Stamina";
  return (
    <ClickableCard label={`${label} details`} href={`/body/stats/${name}`} padding={4}>
      <div className="flex flex-col gap-2">
        <span className="flex items-center gap-2">
          <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: STAT_COLOUR[name] }} />
          <Text weight="semibold">{label}</Text>
        </span>
        {stat.trusted && stat.value !== null ? (
          <>
            <Text type="display-3" hasTabularNumbers>
              {stat.value}
            </Text>
            <Meter label={`${label}: ${stat.value} of 100`} value={stat.value} colour={STAT_COLOUR[name]} />
          </>
        ) : (
          <>
            <Text color="secondary">{waitingFor(stat.progress)}</Text>
            <Meter label={`${label}: how much of what it needs is there`} value={stat.coverage * 100} colour="hsl(var(--muted-foreground) / 0.4)" />
          </>
        )}
      </div>
    </ClickableCard>
  );
}
