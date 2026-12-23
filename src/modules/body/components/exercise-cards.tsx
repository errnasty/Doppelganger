import { Badge } from "@astryxdesign/core/Badge";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { fullDay } from "@/lib/days";
import type { WorkoutDetail } from "@/lib/vitals/types";
import { describeSet } from "@/modules/body/sets";
import { PartDot, partName } from "./body-figure";

/** Each exercise of a session: its sets, and how the best one compares with last time. */
export function ExerciseCards({ exercises }: { exercises: WorkoutDetail["exercises"] }) {
  return (
    <section className="flex flex-col gap-3">
      <Heading level={2}>Exercises</Heading>
      <div className="grid items-start gap-4 md:grid-cols-2 [&>*]:min-w-0">
        {exercises.map((e, i) => (
          <Card key={i} padding={4}>
            <div className="flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <Heading level={3}>{e.label}</Heading>
                  {e.sets[0]?.part && (
                    <span className="flex items-center gap-2">
                      <PartDot part={e.sets[0].part} />
                      <Text type="supporting" color="secondary">
                        {partName(e.sets[0].part)}
                      </Text>
                    </span>
                  )}
                </div>
                {e.record && (
                  <span className="shrink-0">
                    <Badge variant="success" label="Best so far" />
                  </span>
                )}
              </div>
              <ol className="flex flex-col divide-y divide-border">
                {e.sets.map((s, n) => (
                  <li key={n} className="flex justify-between gap-3 py-1.5 first:pt-0 last:pb-0">
                    <Text color="secondary">Set {n + 1}</Text>
                    <Text hasTabularNumbers>{describeSet(s)}</Text>
                  </li>
                ))}
              </ol>
              <div className="flex flex-col gap-0.5">
                {e.last ? (
                  <Text>
                    {e.change ? `Best set ${e.change} from ${e.last.best} on` : "The same best set as on"}{" "}
                    <Link href={`/body/gym/${e.last.workout_id}`}>{fullDay(e.last.date)}</Link>
                  </Text>
                ) : (
                  e.best && <Text color="secondary">The first time in your log.</Text>
                )}
                {(e.one_rep_max_kg !== null || e.volume_kg > 0) && (
                  <Text type="supporting" color="secondary" hasTabularNumbers>
                    {[
                      e.one_rep_max_kg !== null && `About ${Math.round(e.one_rep_max_kg)} kg for a single rep`,
                      e.volume_kg > 0 && `${e.volume_kg.toLocaleString("en-GB")} kg lifted`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                )}
              </div>
            </div>
          </Card>
        ))}
      </div>
    </section>
  );
}
