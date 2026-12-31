import NextLink from "next/link";
import { ChevronRight } from "lucide-react";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import type { PlanDay } from "@/modules/body/lib/plan/rules";
import { sizesOf, titleOf, whenIs } from "@/modules/body/lib/plan/words";
import { PlanIcon } from "./plan-icon";

/** Today's and tomorrow's sessions, from Garmin and the app. The rest is on the Plan screen. */
export function PlanAhead({ days, today, waiting }: { days: PlanDay[]; today: string; waiting: boolean }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <Heading level={2}>Plan</Heading>
        <Link href="/body/plan">Open</Link>
      </div>
      <Card padding={0}>
        <ul className="divide-y divide-border">
          {waiting && <Row title="A suggested change" note="Waiting for your answer" />}
          {days.flatMap(({ day, items }) =>
            items.length ? (
              items.map((item, i) => (
                <Row
                  key={`${day}-${i}`}
                  icon={<PlanIcon item={item} />}
                  title={titleOf(item)}
                  note={[whenIs(day, today), item.status === "done" && "Done"].filter(Boolean).join(" · ")}
                  size={sizesOf(item)[0]}
                />
              ))
            ) : (
              <Row key={day} title="Nothing planned" note={whenIs(day, today)} />
            ),
          )}
        </ul>
      </Card>
    </section>
  );
}

function Row({ icon, title, note, size }: { icon?: React.ReactNode; title: string; note: string; size?: string }) {
  return (
    <li>
      <NextLink href="/body/plan" className="flex min-h-14 items-center gap-3 px-4 py-2.5 -outline-offset-2 hover:bg-accent">
        <span className="grid w-5 shrink-0 place-items-center">{icon}</span>
        <span className="flex min-w-0 flex-1 flex-col">
          <Text maxLines={1}>{title}</Text>
          <Text type="supporting" color="secondary">
            {note}
          </Text>
        </span>
        {size ? <Text hasTabularNumbers>{size}</Text> : <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />}
      </NextLink>
    </li>
  );
}
