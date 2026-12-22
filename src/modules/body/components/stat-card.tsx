import { ClickableCard } from "@astryxdesign/core/ClickableCard";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { Text } from "@astryxdesign/core/Text";
import type { Stat } from "@/lib/vitals/types";

export const STAT_COLOUR = {
  strength: "var(--color-stat-strength)",
  stamina: "var(--color-stat-stamina)",
} as const;

/** A stat's number, or how far its calibration has got. Never a doubtful score. */
export function StatCard({ name, stat }: { name: "strength" | "stamina"; stat: Stat }) {
  const label = name === "strength" ? "Strength" : "Stamina";
  const calibrating = stat.progress ? `Calibrating · ${needs(stat.progress)}` : "Calibrating";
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
            <StatBar label={`${label}: ${stat.value} of 100`} value={stat.value} colour={STAT_COLOUR[name]} />
          </>
        ) : (
          <>
            <Text color="secondary">{calibrating}</Text>
            <ProgressBar label={`${label} calibration`} isLabelHidden value={stat.coverage * 100} />
          </>
        )}
      </div>
    </ClickableCard>
  );
}

/** "bodyweight" is something to supply; "4 of 6 weeks" already reads as progress. */
export function needs(progress: string): string {
  return /^\d/.test(progress) ? progress : `needs ${progress}`;
}

export function StatBar({ label, value, colour }: { label: string; value: number; colour: string }) {
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      className="h-1.5 overflow-hidden rounded-full bg-muted"
    >
      <div className="h-full rounded-full" style={{ width: `${value}%`, background: colour }} />
    </div>
  );
}
