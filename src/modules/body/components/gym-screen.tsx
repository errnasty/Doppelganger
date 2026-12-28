import { Dumbbell } from "lucide-react";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { ClickableCard } from "@astryxdesign/core/ClickableCard";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { Blank } from "@/components/blank";
import { Arrivals } from "@/components/arrivals";
import { Screen } from "@/components/screen";
import type { NextSession as Next, Workout } from "@/lib/vitals/types";
import { dayLabel } from "@/lib/days";
import { summarise, toBlocks } from "@/modules/body/sets";
import { PartDot, partName, partsOf } from "./body-figure";
import { NextSession } from "./next-session";

export function GymScreen({ workouts, more, next }: { workouts: Workout[]; more: boolean; next: Next }) {
  // Years of imported sessions don't each need checking; this week's do.
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
  return (
    <Screen>
      <div className="flex items-center justify-between gap-3">
        <Heading level={1}>Gym log</Heading>
        {/* Phones have the action button instead. */}
        {workouts.length > 0 && (
          <div className="hidden lg:block">
            <Button label="Log a workout" variant={next ? "secondary" : "primary"} href="/body/gym/new" />
          </div>
        )}
      </div>
      {workouts.length === 0 && (
        <Blank
          art="body"
          icon={Dumbbell}
          title="Your gym sessions go here"
          text="Log the sets you did, and the app keeps track of your best lifts. Sessions from a watch appear by themselves."
          action={<Button label="Log a workout" variant="primary" href="/body/gym/new" />}
        />
      )}
      {next && <NextSession next={next} />}
      {workouts.map((w) => (
        <ClickableCard key={w.id} data-row={w.id} label={`${w.name}, ${dayLabel(w.date)}`} href={`/body/gym/${w.id}`} padding={4}>
          <div className="flex flex-col gap-2">
            <div className="flex flex-col">
              <div className="flex items-center justify-between gap-3">
                <Text weight="semibold" maxLines={1}>
                  {w.name}
                </Text>
                {!w.reviewed && w.date >= weekAgo ? (
                  <span className="shrink-0">
                    <Badge variant="info" label="Check weights" />
                  </span>
                ) : (
                  <Text type="supporting" color="secondary" maxLines={1}>
                    {partsOf(w.sets).map(partName).join(", ")}
                  </Text>
                )}
              </div>
              <Text type="supporting" color="secondary">
                {[
                  dayLabel(w.date),
                  w.minutes ? `${w.minutes} min` : null,
                  w.volume_kg ? `${w.volume_kg.toLocaleString("en-GB")} kg` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            </div>
            <ul className="flex flex-col gap-0.5">
              {byExercise(w.sets).map(([label, sets]) => (
                <li key={label} className="flex items-center justify-between gap-3">
                  <span className="flex min-w-0 items-center gap-2">
                    <PartDot part={sets[0].part} />
                    <Text maxLines={1}>{label}</Text>
                  </span>
                  <span className="shrink-0">
                    <Text color="secondary" hasTabularNumbers>
                      {summarise(sets)}
                    </Text>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </ClickableCard>
      ))}
      <Arrivals rows={workouts.map((w) => w.id).join()} />
      {more && (
        <Text>
          <Link href={`/body/gym?before=${workouts[workouts.length - 1].date}`}>Older workouts</Link>
        </Text>
      )}
    </Screen>
  );
}

/** One line per exercise, however the session was ordered. */
function byExercise(sets: Workout["sets"]): [string, Workout["sets"]][] {
  const lines = new Map<string, Workout["sets"]>();
  for (const block of toBlocks(sets)) {
    const same = sets.filter((s) => s.exercise === block.exercise && s.category === block.category);
    lines.set(block.label, same);
  }
  return [...lines];
}
