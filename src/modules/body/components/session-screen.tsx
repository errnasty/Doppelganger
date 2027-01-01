import { Award } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { SymbolArt } from "@/components/symbols/symbol-art";
import { TraceChart } from "@/components/charts/line-chart";
import { Figures, type FigureItem } from "@/components/figures";
import { Meter } from "@/components/meter";
import { Screen } from "@/components/screen";
import { fullDay } from "@/lib/days";
import type { ActivityDetail, WorkoutDetail } from "@/lib/vitals/types";
import { ActivityBadge } from "@/modules/body/components/activity-icon";
import { ActivityFill } from "@/modules/body/components/activity-fill";
import { DeleteUpload } from "@/modules/body/components/delete-upload";
import { ExerciseCards } from "@/modules/body/components/exercise-cards";
import { Muscles } from "@/modules/body/components/muscles";
import { RouteMap, RouteNote } from "@/modules/body/components/route-map";
import { RestoreSession } from "@/modules/body/components/restore-session";
import { kilos, volumeNote } from "@/modules/body/sets";

type Props =
  | { activity: ActivityDetail; workout: WorkoutDetail | null }
  | { activity: null; workout: WorkoutDetail };

/** One session in full: what the watch recorded, what was lifted, or both. */
export function SessionScreen({ activity, workout, close }: Props & { close?: string }) {
  const day = activity?.date ?? workout!.date;
  const name = workout?.name ?? activity!.name;
  const about = [
    // "Running" under "Running" says nothing.
    activity && activity.type_label !== name ? activity.type_label : null,
    fullDay(day),
    activity?.time,
  ];
  return (
    <Screen wide close={close}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <ActivityBadge type={activity?.type ?? "strength_training"} large />
          <div className="flex min-w-0 flex-col gap-1">
            <Heading level={close === undefined ? 1 : 2}>{name}</Heading>
            <Text color="secondary">{about.filter(Boolean).join(" · ")}</Text>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
          {workout && <Button label={workout.sets.length ? "Edit sets" : "Add sets"} href={`/body/gym/${workout.id}/edit`} />}
          {activity?.uploaded && <DeleteUpload id={activity.id} />}
        </div>
      </div>

      {activity?.pending && <ActivityFill id={activity.id} />}
      {activity?.removed_workout_id && <RestoreSession id={activity.removed_workout_id} />}
      {workout?.from_garmin && !workout.reviewed && (
        <Banner
          status="info"
          title="Your watch guessed these sets"
          description="Edit them if a weight or exercise is wrong."
        />
      )}
      {activity?.records.map((r) => (
        <p key={r.label} className="flex items-center gap-2">
          <Award aria-hidden className="h-5 w-5 shrink-0" />
          <Text weight="semibold">
            Your record: {r.label}, {r.value}
          </Text>
        </p>
      ))}

      <Card padding={4}>
        <div className="flex flex-col gap-4">
          <Figures items={figures(activity, workout)} />
          {activity && activity.usual_of > 0 && (
            <Text type="supporting" color="secondary">
              “Usually” is the middle value of the {activity.usual_of} before this of the same kind.
            </Text>
          )}
        </div>
      </Card>

      {workout && <Muscles muscles={workout.muscles} />}
      {workout && workout.exercises.length > 0 && <ExerciseCards id={workout.id} exercises={workout.exercises} />}
      {activity && <Recording activity={activity} />}
    </Screen>
  );
}

function figures(activity: ActivityDetail | null, workout: WorkoutDetail | null): FigureItem[] {
  const recorded = activity?.figures.map((f) => ({
    label: f.label,
    value: f.value,
    note: f.usual ? `usually ${f.usual}` : null,
  }));
  return [
    ...(workout?.sets.length
      ? [{ label: "Total volume", value: workout.volume_kg ? kilos(workout.volume_kg) : "–", note: volumeNote(workout.sets) }]
      : []),
    ...(recorded ?? (workout?.minutes ? [{ label: "Time", value: `${workout.minutes} min` }] : [])),
    ...(workout ? [{ label: "Sets", value: String(workout.sets.length) }] : []),
  ];
}

/** What only a watch knows: the route, the traces, the zones and the laps. */
function Recording({ activity }: { activity: ActivityDetail }) {
  const { route, traces, zones, laps, note } = activity;
  return (
    <>
      {(route || traces.length > 0) && (
        <div data-tour="workout" className="grid items-start gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))] [&>*]:min-w-0">
          {route && (
            <Card padding={4}>
              <div className="flex flex-col gap-3">
                <Heading level={3} accessibilityLevel={2}>
                  Route
                </Heading>
                <SymbolArt
                  art={{ kind: "route", path: route, heart: heartAlong(activity) }}
                  once={`route-${activity.id}`}
                  label={routeLabel(activity)}
                  className="h-64 md:h-56"
                >
                  <RouteMap path={route} label={routeLabel(activity)} />
                </SymbolArt>
                <RouteNote heart={heartAlong(activity).length > 0} />
              </div>
            </Card>
          )}
          {traces.map((t) => (
            <Card key={t.metric} padding={4}>
              <div className="flex flex-col gap-3">
                <Heading level={3} accessibilityLevel={2}>
                  {t.label}
                  {UNIT[t.metric] ? ` (${UNIT[t.metric]})` : ""}
                </Heading>
                <TraceChart title={t.label} points={t.points} pace={t.metric === "pace"} />
              </div>
            </Card>
          ))}
        </div>
      )}
      {note && <Text>{note}</Text>}
      <div className="grid items-start gap-6 grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))] [&>*]:min-w-0">
        {zones.length > 0 && (
          <section className="flex flex-col gap-3">
            <Heading level={2}>Heart rate zones</Heading>
            <Card padding={4}>
              <ul className="flex flex-col gap-4">
                {zones.map((z) => (
                  <li key={z.zone} className="flex flex-col gap-1.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <Text>
                        {z.name}
                        {z.range && <span className="text-muted-foreground"> {z.range}</span>}
                      </Text>
                      <span className="shrink-0">
                        <Text hasTabularNumbers>{z.time}</Text>
                      </span>
                    </div>
                    <Meter label={`${z.name}: ${z.percent}% of the time`} value={z.percent} colour="var(--color-accent)" />
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        )}
        {laps.length > 0 && <Laps laps={laps} />}
      </div>
    </>
  );
}

const routeLabel = ({ distance }: ActivityDetail) => `The shape of your route${distance ? `, ${distance}` : ""}`;
const heartAlong = (activity: ActivityDetail) =>
  (activity.traces.find((t) => t.metric === "heart_rate")?.points ?? []).map(({ at, value }) => ({ at, value }));

/** Pace reads as minutes and says so in its axis. */
const UNIT: Record<string, string> = { heart_rate: "bpm", speed: "km/h", elevation: "m", power: "W" };

function Laps({ laps }: { laps: ActivityDetail["laps"] }) {
  const columns = (
    [
      ["Distance", "distance"],
      ["Time", "time"],
      [laps.some((l) => l.speed?.includes("km/h")) ? "Speed" : "Pace", "speed"],
      ["Heart rate", "avg_hr"],
    ] as const
  ).filter(([, key]) => laps.some((l) => l[key]));
  return (
    <section className="flex flex-col gap-3">
      <Heading level={2} id="laps">
        Laps
      </Heading>
      <Card padding={0}>
        <div
          role="region"
          aria-labelledby="laps"
          tabIndex={0}
          className="overflow-x-auto rounded-[inherit] px-4 py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <table className="w-full whitespace-nowrap text-sm tabular-nums">
            <thead className="text-muted-foreground">
              <tr>
                <th scope="col" className="py-2 pr-3 text-left font-normal">
                  Lap
                </th>
                {columns.map(([label]) => (
                  <th key={label} scope="col" className="py-2 pl-3 text-right font-normal">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {laps.map((lap) => (
                <tr key={lap.number} className={lap.fastest ? "border-t border-border font-semibold" : "border-t border-border"}>
                  <th scope="row" className={`py-2 pr-3 text-left ${lap.fastest ? "" : "font-normal"}`}>
                    {lap.number}
                    {lap.fastest && <span className="sr-only"> (fastest)</span>}
                  </th>
                  {columns.map(([label, key]) => (
                    <td key={label} className="py-2 pl-3 text-right">
                      {lap[key] ?? "–"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      {laps.some((l) => l.fastest) && (
        <Text type="supporting" color="secondary">
          Your fastest full lap is in bold.
        </Text>
      )}
    </section>
  );
}
