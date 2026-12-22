"use client";

import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Text } from "@astryxdesign/core/Text";
import { useSave } from "@/components/use-save";
import { setHoldingCost } from "@/modules/money/actions";

/** Asks for the average cost when nothing the broker sends can tell it. */
export function OwnCost({
  id,
  broker,
  currency,
  average,
  entered,
}: {
  id: string;
  broker: string;
  currency: string;
  /** What is shown now, if anything. */
  average: number | null;
  /** Whether that came from here. */
  entered: boolean;
}) {
  const { error, pending, save, setError } = useSave();
  const [open, setOpen] = useState(average === null);
  const [typed, setTyped] = useState<number | null>(entered ? average : null);
  const send = (value: number | null) => save(() => setHoldingCost(id, value), () => setOpen(value === null));

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Text color="secondary">
          {entered ? "You entered the average cost. Later trades are added to it." : `${broker} left out the cost, so it's worked out from your trades.`}
        </Text>
        <Button label={entered ? "Change it" : "Correct it"} size="sm" onClick={() => setOpen(true)} />
      </div>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        // The box reports its number once you leave it, so Save can't wait for one.
        if (typed) send(typed);
        else setError("Type what you paid per share.");
      }}
      className="flex max-w-md flex-col gap-3"
    >
      <NumberInput
        label="Average cost per share"
        description={
          average === null
            ? `${broker} doesn't say what you paid, and some of it was bought before its report starts. Copy the average price from ${broker}'s own app, and later trades are added to it.`
            : `The average price ${broker}'s own app shows for it now.`
        }
        units={currency}
        min={0}
        step={0.0001}
        value={typed}
        onChange={setTyped}
        hasClear
      />
      {error && <Banner status="error" title={error} />}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" label="Save" variant="primary" isLoading={pending} />
        {average !== null && <Button label="Cancel" variant="ghost" isDisabled={pending} onClick={() => setOpen(false)} />}
        {entered && <Button label="Remove" variant="ghost" isDisabled={pending} onClick={() => send(null)} />}
      </div>
    </form>
  );
}
