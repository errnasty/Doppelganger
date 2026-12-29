import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { Meter } from "@/components/meter";
import { fullDay } from "@/lib/days";
import type { Race } from "@/lib/vitals/types";
import { formatRaceTime } from "@/modules/body/format";
import { paceSaid } from "@/modules/body/lib/race";

const km = (metres: number) => `${Math.round(metres / 100) / 10}`;

/** The race goal as something to follow: the days left, this week's running, and whether it's in reach. */
export function RaceAhead({ race }: { race: Race }) {
  const { label, target_s, date, days_left, week } = race;
  const over = days_left !== null && days_left < 0;
  const said = paceSaid(race);
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <Heading level={2}>Race plan</Heading>
        <Link href="/body/stats/stamina">Change</Link>
      </div>
      <Card padding={4}>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col">
            {days_left !== null && !over && (
              <span className="flex items-baseline gap-2">
                <Text type="display-2" hasTabularNumbers>
                  {days_left === 0 ? "Today" : days_left}
                </Text>
                {days_left > 0 && <Text color="secondary">{days_left === 1 ? "day to go" : "days to go"}</Text>}
              </span>
            )}
            <Text>
              {label} in {formatRaceTime(target_s)}
              {date && `, ${over ? "was " : ""}${fullDay(date)}`}
            </Text>
          </div>
          {said && <Text as="p">{said}</Text>}
          {!over && week.target_m !== null && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <Text>Running this week</Text>
                <Text hasTabularNumbers>
                  {km(week.done_m)} of {km(week.target_m)} km
                </Text>
              </div>
              <Meter name="race-week" label="Running this week, of the target" value={Math.min(100, (week.done_m / week.target_m) * 100)} colour="var(--color-accent)" />
              <Text type="supporting" color="secondary">
                {week.source === "plan" ? "From your Garmin plan." : "Your usual week, from the last 4."}
              </Text>
            </div>
          )}
          {!date && (
            <Text color="secondary">
              <Link href="/body/stats/stamina">Add the race date</Link> to count down to it.
            </Text>
          )}
        </div>
      </Card>
    </section>
  );
}
