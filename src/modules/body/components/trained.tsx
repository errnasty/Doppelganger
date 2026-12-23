import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { PARTS, type Trained as Lately } from "@/lib/vitals/types";
import { BodyFigure, PartDot, partName } from "./body-figure";

/** Which parts of the body got work lately, and how many sets each. */
export function Trained({ trained: { days, parts, unknown } }: { trained: NonNullable<Lately> }) {
  const done = PARTS.filter((p) => parts[p]);
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col">
        <Heading level={2}>What you’ve trained</Heading>
        <Text type="supporting" color="secondary">
          {done.length || unknown ? `Sets in the last ${days} days` : `No sets in the last ${days} days`}
        </Text>
      </div>
      <Card padding={4}>
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
            <BodyFigure parts={done} className="h-44" />
            <ul className="flex min-w-28 max-w-60 flex-1 flex-col gap-1.5">
              {PARTS.map((p) => (
                <li key={p} className="flex items-center gap-2">
                  <PartDot part={parts[p] ? p : null} />
                  <span className="flex-1">
                    <Text>{partName(p)}</Text>
                  </span>
                  {parts[p] ? (
                    <Text weight="semibold" hasTabularNumbers>
                      {parts[p]}
                    </Text>
                  ) : (
                    <Text color="secondary">
                      <span aria-hidden>–</span>
                      <span className="sr-only">none</span>
                    </Text>
                  )}
                </li>
              ))}
            </ul>
          </div>
          {unknown > 0 && (
            <Text type="supporting" color="secondary">
              {unknown === 1 ? "1 more set isn’t" : `${unknown} more sets aren’t`} counted, because the exercise has no name in your gym log.
            </Text>
          )}
        </div>
      </Card>
    </section>
  );
}
