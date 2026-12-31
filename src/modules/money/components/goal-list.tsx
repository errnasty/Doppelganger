import NextLink from "next/link";
import { Card } from "@astryxdesign/core/Card";
import { Text } from "@astryxdesign/core/Text";
import { Meter } from "@/components/meter";
import { fullDay } from "@/lib/days";
import { Balance } from "@/modules/money/components/balance";
import { money } from "@/modules/money/format";
import { paceOf } from "@/modules/money/lib/goals";
import type { Goal } from "@/modules/money/store";

/** Savings goals: how far each is, and what it takes a month. */
export function Goals({ goals, today }: { goals: Goal[]; today: string }) {
  return (
    <Card padding={0}>
      <ul className="divide-y divide-border">
        {goals.map((g) => {
          const pace = paceOf(g, today);
          const whole = (n: number) => money(n, g.currency, true);
          const by = g.due && fullDay(g.due);
          return (
            <li key={g.id}>
              <NextLink href={`/money/goals/${g.id}`} className="flex flex-col gap-2 px-4 py-3 -outline-offset-2 hover:bg-accent">
                <span className="flex items-baseline justify-between gap-3">
                  <Text maxLines={1}>{g.name}</Text>
                  <span className="shrink-0">
                    <Text hasTabularNumbers>
                      <Balance>{whole(g.saved)}</Balance> of {whole(g.target)}
                    </Text>
                  </span>
                </span>
                <Meter name={`goal-${g.id}`} label={`${g.name}, saved so far`} value={pace.percent} colour="var(--color-accent)" />
                <Text type="supporting" color="secondary" hasTabularNumbers>
                  {!pace.left
                    ? "All there."
                    : [`${pace.percent}%`, pace.late ? `was due ${by}` : pace.aMonth !== null ? `${whole(Math.ceil(pace.aMonth))} a month to have it by ${by}` : `${whole(pace.left)} to go`].join(", ")}
                </Text>
                <Text type="supporting" color="secondary" maxLines={1}>
                  {g.account ? `Follows ${g.account}` : "You update this one yourself. Connect an account"}
                </Text>
              </NextLink>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
