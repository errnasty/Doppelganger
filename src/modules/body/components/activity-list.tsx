import NextLink from "next/link";
import { ChevronRight } from "lucide-react";
import { Card } from "@astryxdesign/core/Card";
import { Text } from "@astryxdesign/core/Text";
import type { Activity } from "@/lib/vitals/types";
import { dayLabel } from "@/lib/days";
import { kilos } from "@/modules/body/sets";
import { ActivityBadge } from "./activity-icon";

/** How far, or for the gym how much. */
const much = (a: Activity) => a.distance ?? (a.volume_kg ? kilos(a.volume_kg) : null);

/** Activities, a row each: what and when, then how far, how much or how long. Each opens in full. */
export function ActivityList({ activities }: { activities: Activity[] }) {
  return (
    <Card padding={0}>
      <ul className="divide-y divide-border">
        {activities.map((a) => (
          <li key={a.id}>
            <NextLink
              href={`/body/activities/${a.id}`}
              className="flex items-center justify-between gap-3 px-4 py-3 -outline-offset-2 hover:bg-accent"
            >
              <ActivityBadge type={a.type} />
              <span className="flex min-w-0 flex-1 flex-col">
                <Text weight="semibold" maxLines={1}>
                  {a.name}
                </Text>
                <Text type="supporting" color="secondary">
                  {[dayLabel(a.date), a.avg_hr].filter(Boolean).join(" · ")}
                </Text>
              </span>
              <span className="flex shrink-0 flex-col items-end">
                <Text hasTabularNumbers>{much(a) ?? a.duration}</Text>
                {much(a) && (
                  <Text type="supporting" color="secondary" hasTabularNumbers>
                    {a.duration}
                  </Text>
                )}
              </span>
              <ChevronRight aria-hidden className="-mr-1 h-4 w-4 shrink-0 text-muted-foreground" />
            </NextLink>
          </li>
        ))}
      </ul>
    </Card>
  );
}
