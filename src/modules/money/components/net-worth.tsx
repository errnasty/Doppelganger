"use client";

import { useEffect, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Text } from "@astryxdesign/core/Text";
import { LineChart, type ChartPoint } from "@/components/charts/line-chart";
import { money, signed } from "@/modules/money/format";

// Whether it's on show, kept while someone looks at a month and then a year. It
// starts hidden each time the app is opened, and goes back to that when they leave.
let open = false;

/** The total and how it moved. The figures wait for a tap; the shape of the line doesn't give them away. */
export function NetWorth({ points, currency }: { points: ChartPoint[]; currency: string }) {
  const [shown, setShown] = useState(open);
  const show = (next: boolean) => {
    open = next;
    setShown(next);
  };
  useEffect(() => {
    const leave = () => document.visibilityState === "hidden" && show(false);
    document.addEventListener("visibilitychange", leave);
    return () => document.removeEventListener("visibilitychange", leave);
  }, []);
  const total = points.at(-1)?.value ?? 0;
  const Icon = shown ? EyeOff : Eye;
  return (
    <Card padding={4} className="tinted tinted-large">
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <Text type="display-2" hasTabularNumbers>
              {shown ? (
                money(total, currency, true)
              ) : (
                <>
                  <span aria-hidden>••••••</span>
                  <span className="sr-only">Hidden</span>
                </>
              )}
            </Text>
            {shown && points.length > 1 && (
              <Text color="secondary" hasTabularNumbers>
                {signed(total - points[0].value, currency, true)}
              </Text>
            )}
          </div>
          <Button
            label={shown ? "Hide" : "Show"}
            aria-label={shown ? "Hide net worth" : "Show net worth"}
            variant="ghost"
            className="-mr-3 shrink-0"
            icon={<Icon className="h-4 w-4" />}
            onClick={() => show(!shown)}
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
