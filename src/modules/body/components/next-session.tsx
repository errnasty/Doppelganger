import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { dayLabel } from "@/lib/days";
import type { NextSession as Next } from "@/lib/vitals/types";
import { summarise } from "@/modules/body/sets";

/** The session whose turn it is, with weights that follow from the last time. */
export function NextSession({ next }: { next: NonNullable<Next> }) {
  return (
    <section aria-label="Next session" className="flex flex-col">
      <Card padding={4}>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col">
            <Heading level={2}>Next session</Heading>
            <Text type="supporting" color="secondary">
              {next.turns
                ? `Based on ${dayLabel(next.like_date)}, the one you haven’t done for longest`
                : `Based on ${dayLabel(next.like_date)}`}
            </Text>
          </div>
          <ul className="flex flex-col gap-3">
            {next.exercises.map((e) => (
              <li key={e.label} className="flex flex-col">
                <span className="flex items-baseline justify-between gap-3">
                  <Text maxLines={1}>{e.label}</Text>
                  <span className="shrink-0">
                    <Text weight="semibold" hasTabularNumbers>
                      {summarise(e.sets)}
                    </Text>
                  </span>
                </span>
                <Text type="supporting" color="secondary">
                  {e.why}
                </Text>
              </li>
            ))}
          </ul>
          <Button label="Start with this" variant="secondary" href="/body/gym/new?from=next" />
        </div>
      </Card>
    </section>
  );
}
