import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { dayLabel } from "@/lib/days";
import type { NextSession as Next } from "@/lib/vitals/types";
import { summarise } from "@/modules/body/sets";
import { BodyFigure, PartDot, partName, partsOf } from "./body-figure";

/** The session whose turn it is, with weights that follow from the last time. */
export function NextSession({ next }: { next: NonNullable<Next> }) {
  return (
    <section aria-label="Next session" className="flex flex-col">
      <Card padding={4} className="tinted tinted-large">
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex min-w-0 flex-col gap-1">
              <Heading level={2}>Next session</Heading>
              <Text type="supporting" color="secondary">
                {next.turns
                  ? `Based on ${dayLabel(next.like_date)}, the one you haven’t done for longest`
                  : `Based on ${dayLabel(next.like_date)}`}
              </Text>
            </div>
            <BodyFigure parts={partsOf(next.exercises.flatMap((e) => e.sets))} className="h-28" />
          </div>
          <ul className="flex flex-col gap-3">
            {next.exercises.map((e) => {
              const part = e.sets[0]?.part ?? null;
              return (
                <li key={e.label} className="flex flex-col">
                  <span className="flex items-center justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-2">
                      <PartDot part={part} />
                      <Text maxLines={1}>{e.label}</Text>
                    </span>
                    <span className="shrink-0">
                      <Text weight="semibold" hasTabularNumbers>
                        {summarise(e.sets)}
                      </Text>
                    </span>
                  </span>
                  <Text type="supporting" color="secondary" className="pl-[1.125rem]">
                    {part ? `${partName(part)} · ${e.why}` : e.why}
                  </Text>
                </li>
              );
            })}
          </ul>
          <Button label="Start with this" variant="primary" href="/body/gym/new?from=next" />
        </div>
      </Card>
    </section>
  );
}
