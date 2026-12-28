import { Footprints, Upload } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { Blank } from "@/components/blank";
import { Screen } from "@/components/screen";
import type { ActivityLog } from "@/lib/vitals/types";
import { ActivityList } from "@/modules/body/components/activity-list";
import { ActivityTypePicker } from "@/modules/body/components/activity-type-picker";

const PATH = "/body/activities";

/** Everything recorded on the watch or uploaded, by month. */
export function ActivitiesScreen({ activities, more, types, type }: ActivityLog & { type?: string }) {
  const months = Map.groupBy(activities, (a) => a.date.slice(0, 7));
  const older = new URLSearchParams({
    ...(type && { type }),
    before: activities.at(-1)?.started_at ?? "",
  });
  return (
    <Screen>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Heading level={1}>Activities</Heading>
        <div className="flex items-center gap-2">
          {types.length > 1 && <ActivityTypePicker types={types} value={type ?? ""} path={PATH} />}
          {(activities.length > 0 || type) && <Button label="Upload" icon={<Upload className="h-4 w-4" />} href={`${PATH}/upload`} />}
        </div>
      </div>
      {activities.length === 0 && (
        <Blank
          art="body"
          icon={Footprints}
          title={type ? "None of this kind yet" : "Your runs, rides and walks go here"}
          text={
            type
              ? "Choose another kind above, or see everything."
              : "Bring in years of them at once from Strava or another app, or connect a watch and they arrive by themselves."
          }
          action={
            type ? (
              <Button label="See everything" variant="primary" href={PATH} />
            ) : (
              <Button label="Upload activities" variant="primary" href={`${PATH}/upload`} />
            )
          }
          more={type ? undefined : <Button label="Connect a watch" variant="ghost" href="/body" />}
        />
      )}
      {[...months].map(([month, some]) => (
        <section key={month} className="flex flex-col gap-3">
          <Heading level={2}>{monthName(month)}</Heading>
          <ActivityList activities={some} />
        </section>
      ))}
      {more && (
        <Text>
          <Link href={`${PATH}?${older}`}>Older activities</Link>
        </Text>
      )}
    </Screen>
  );
}

const monthName = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
