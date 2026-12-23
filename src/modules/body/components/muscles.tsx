import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import type { Muscle, WorkoutDetail } from "@/lib/vitals/types";
import { MuscleDot, MuscleFigure, muscleName } from "./body-figure";

/** The muscles a session was for, and those that helped, drawn and written. */
export function Muscles({ muscles: { main, also, unknown } }: { muscles: WorkoutDetail["muscles"] }) {
  if (!main.length) return null;
  return (
    <section className="flex flex-col gap-3">
      <Heading level={2}>Muscles worked</Heading>
      <Card padding={4}>
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
            <MuscleFigure main={main} also={also} className="mx-auto h-60 sm:mx-0" />
            <dl className="flex min-w-48 flex-1 flex-col gap-4">
              <List title="Main muscles" muscles={main} />
              {also.length > 0 && <List title="Helped" muscles={also} helped />}
            </dl>
          </div>
          {unknown > 0 && (
            <Text type="supporting" color="secondary">
              {unknown === 1 ? "1 set isn’t" : `${unknown} sets aren’t`} counted, because the exercise has no name. Edit the sets to name it.
            </Text>
          )}
        </div>
      </Card>
    </section>
  );
}

function List({ title, muscles, helped }: { title: string; muscles: Muscle[]; helped?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="flex items-center gap-2">
        <MuscleDot helped={helped} />
        <Text weight="semibold">{title}</Text>
      </dt>
      <dd className="pl-[1.125rem]">
        <Text color="secondary">{sentence(muscles)}</Text>
      </dd>
    </div>
  );
}

/** "Chest, triceps and upper back" */
export function sentence(muscles: Muscle[]): string {
  const said = new Intl.ListFormat("en-GB").format(muscles.map(muscleName));
  return said.charAt(0).toUpperCase() + said.slice(1);
}
