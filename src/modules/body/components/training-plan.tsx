import NextLink from "next/link";
import { CircleCheck } from "lucide-react";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { addDays, dayLabel } from "@/lib/days";
import type { TrainingPlan as Plan } from "@/lib/vitals/types";

/** What Garmin has planned for the week ahead. */
export function TrainingPlan({ plan, workouts }: { plan: Pick<Plan, "today" | "name">; workouts: Plan["workouts"] }) {
  const when = (day: string) => (day === plan.today ? "Today" : day === addDays(plan.today, 1) ? "Tomorrow" : dayLabel(day));
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col">
        <Heading level={2}>Training plan</Heading>
        <Text type="supporting" color="secondary">
          {plan.name ? `${plan.name}, from Garmin` : "From Garmin"}
        </Text>
      </div>
      <Card padding={0}>
        <ul className="divide-y divide-border">
          {workouts.map((w, i) => {
            const row = (
              <>
                <span className="flex min-w-0 flex-1 flex-col">
                  <Text weight={w.date === plan.today ? "semibold" : "normal"} maxLines={1}>
                    {w.rest ? "Rest day" : (w.name ?? "Workout")}
                  </Text>
                  <Text type="supporting" color="secondary">
                    {[when(w.date), w.race ? "Race" : null].filter(Boolean).join(" · ")}
                  </Text>
                </span>
                {w.activity_id ? (
                  <span className="flex shrink-0 items-center gap-1.5">
                    <CircleCheck aria-hidden className="h-4 w-4" />
                    <Text>Done</Text>
                  </span>
                ) : (
                  <span className="flex shrink-0 flex-col items-end">
                    <Text hasTabularNumbers>{w.distance ?? w.duration}</Text>
                    {w.distance && w.duration && (
                      <Text type="supporting" color="secondary" hasTabularNumbers>
                        {w.duration}
                      </Text>
                    )}
                  </span>
                )}
              </>
            );
            const inside = "flex items-center justify-between gap-3 px-4 py-3";
            return (
              <li key={i}>
                {w.activity_id ? (
                  <NextLink href={`/body/activities/${w.activity_id}`} className={`${inside} -outline-offset-2 hover:bg-accent`}>
                    {row}
                  </NextLink>
                ) : (
                  <div className={inside}>{row}</div>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
    </section>
  );
}
