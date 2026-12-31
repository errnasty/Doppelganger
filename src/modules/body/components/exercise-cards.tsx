import { Badge } from "@astryxdesign/core/Badge";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { SymbolArt } from "@/components/symbols/symbol-art";
import { fullDay } from "@/lib/days";
import type { WorkoutDetail } from "@/lib/vitals/types";
import { restForSets, restSaid, restTook, usualRest } from "@/modules/body/lib/plan/rest";
import { describeSet, kilos, newBest } from "@/modules/body/sets";
import { sentence } from "./muscles";

/** Each exercise of a session: its sets, and how the best one compares with last time. */
export function ExerciseCards({ id, exercises }: { id: string; exercises: WorkoutDetail["exercises"] }) {
  // One moment for the session. The other bests have their badge.
  const moment = exercises.findIndex(newBest);
  return (
    <section className="flex flex-col gap-3">
      <Heading level={2}>Exercises</Heading>
      <div className="grid items-start gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))] [&>*]:min-w-0">
        {exercises.map((e, i) => (
          <Card key={i} padding={4}>
            <div className="flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <Heading level={3}>{e.label}</Heading>
                  {e.main.length > 0 && (
                    <Text type="supporting" color="secondary">
                      {sentence(e.main)}
                      {e.also.length > 0 && `, helped by ${sentence(e.also).toLowerCase()}`}
                    </Text>
                  )}
                </div>
                {e.record && (
                  <span className="shrink-0">
                    <Badge variant="success" label="Best so far" />
                  </span>
                )}
              </div>
              {i === moment && <Best lift={newBest(e)!} once={`best:${id}`} />}
              <ol className="flex flex-col divide-y divide-border">
                {e.sets.map((s, n) => (
                  <li key={n} className="flex justify-between gap-3 py-1.5 first:pt-0 last:pb-0">
                    <Text color="secondary" hasTabularNumbers>
                      Set {n + 1}
                      {s.rest_s ? ` · then ${restTook(s.rest_s)} rest` : ""}
                    </Text>
                    <Text hasTabularNumbers>{describeSet(s)}</Text>
                  </li>
                ))}
              </ol>
              <div className="flex flex-col gap-0.5">
                <Rest sets={e.sets} />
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
                      e.volume_kg > 0 && `${kilos(e.volume_kg)} volume`,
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

/** How long to rest between these sets, beside how long they did. */
function Rest({ sets }: { sets: WorkoutDetail["exercises"][number]["sets"] }) {
  const [wanted, took] = [restForSets(sets), usualRest(sets)];
  if (!wanted) return null;
  return (
    <Text hasTabularNumbers>
      Suggested rest {restSaid(wanted)}
      {took ? `, yours about ${restTook(took)}` : ""}
    </Text>
  );
}

/** The figure that went up, turning from last time's into the new one. */
function Best({ lift: { from, to, said }, once }: { lift: NonNullable<ReturnType<typeof newBest>>; once: string }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <SymbolArt art={{ kind: "best", from, to }} once={once} className="h-28 max-w-xs" />
      <Text weight="semibold">{said}</Text>
    </div>
  );
}
