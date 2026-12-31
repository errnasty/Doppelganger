"use client";

import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { SaveButton } from "@/components/save-button";
import { Screen } from "@/components/screen";
import { useSave } from "@/components/use-save";
import { saveAllocation } from "@/modules/money/actions";
import { HOLDING_TYPES, TYPES, type Allocation, type HoldingType } from "@/modules/money/lib/portfolio";
import type { TypedHolding } from "@/modules/money/world";

const AIMS = TYPES.filter((t) => t !== "Other");

/** The mix someone aims for, and what type each holding counts as. */
export function AllocationForm({ allocation, holdings }: { allocation: Allocation; holdings: TypedHolding[] }) {
  const { error, pending, saved, save } = useSave();
  const [targets, setTargets] = useState(allocation.targets);
  const [types, setTypes] = useState(allocation.types);
  const total = Object.values(targets).reduce((sum, n) => sum + (n ?? 0), 0);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    save(() => saveAllocation({ targets, types }), "/money/investments", { tick: true });
  }

  return (
    <Screen>
      <Heading level={1}>Allocation</Heading>
      <form onSubmit={submit} className="flex flex-col gap-8">
        <section className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <Heading level={2}>Targets</Heading>
            <Text color="secondary">Marked on the Allocation chart. Leave them empty for none.</Text>
          </div>
          <div className="grid grid-cols-2 gap-4 [&>*]:min-w-0">
            {AIMS.map((t) => (
              <NumberInput
                key={t}
                label={t}
                units="%"
                hasClear
                min={0}
                max={100}
                step={1}
                value={targets[t] ?? null}
                placeholder="0"
                onChange={(n) => setTargets(({ [t]: _, ...rest }) => (n ? { ...rest, [t]: Math.round(n) } : rest))}
              />
            ))}
          </div>
          <Text color="secondary" hasTabularNumbers>
            Total {total}%{total && total !== 100 ? `, ${total < 100 ? `${100 - total}% left` : `${total - 100}% too much`}` : ""}
          </Text>
        </section>
        {holdings.length > 0 && (
          <section className="flex flex-col gap-3">
            <Heading level={2}>Types</Heading>
            <Card padding={0}>
              <ul className="divide-y divide-border">
                {holdings.map((h) => (
                  <li key={h.key} className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate font-semibold">{h.symbol}</span>
                      <span className="truncate text-sm text-muted-foreground">{h.name}</span>
                    </span>
                    <span className="w-40 shrink-0">
                      <Selector
                        label={`Type of ${h.symbol}`}
                        isLabelHidden
                        options={HOLDING_TYPES.map((t) => ({ value: t, label: t }))}
                        value={types[h.key] ?? h.type}
                        onChange={(t) => setTypes((now) => ({ ...now, [h.key]: t as HoldingType }))}
                      />
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        )}
        {error && <Banner status="error" title={error} />}
        <SaveButton type="submit" label="Save" variant="primary" size="lg" pending={pending} saved={saved} isDisabled={total !== 0 && total !== 100} />
      </form>
    </Screen>
  );
}
