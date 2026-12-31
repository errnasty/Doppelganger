"use client";

import { Eye, EyeOff } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Text } from "@astryxdesign/core/Text";
import { LineChart, type ChartPoint } from "@/components/charts/line-chart";
import { Hideable } from "@/components/hideable";
import { money, signed } from "@/modules/money/format";
import { useShown } from "./shown";

/** The total and how it moved. The figures wait for a tap; the shape of the line doesn't give them away. */
export function NetWorth({ points, currency }: { points: ChartPoint[]; currency: string }) {
  const { shown, toggle } = useShown();
  const total = points.at(-1)?.value ?? 0;
  const Icon = shown ? EyeOff : Eye;
  return (
    <Card padding={4} className="tinted tinted-large">
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <Text type="display-2" hasTabularNumbers>
              <Hideable shown={shown} dots={6}>
                {money(total, currency, true)}
              </Hideable>
            </Text>
            {shown && points.length > 1 && (
              <Text color="secondary" hasTabularNumbers>
                {signed(total - points[0].value, currency, true)}
              </Text>
            )}
          </div>
          <Button
            label={shown ? "Hide" : "Show"}
            data-tour="show-amounts"
            aria-label={shown ? "Hide net worth and balances" : "Show net worth and balances"}
            variant="ghost"
            className="-mr-3 shrink-0"
            icon={<Icon className="h-4 w-4" />}
            onClick={toggle}
          />
        </div>
        {points.length > 1 && (
          <LineChart
            title="Net worth"
            filled
            hideValues={!shown}
            points={points.map((p) => ({ ...p, label: shown ? money(p.value, currency, true) : "Hidden" }))}
          />
        )}
      </div>
    </Card>
  );
}
