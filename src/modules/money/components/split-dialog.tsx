"use client";

import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Text } from "@astryxdesign/core/Text";
import { useSave } from "@/components/use-save";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { splitPayment } from "@/modules/money/actions";
import { sayWithNote } from "@/modules/money/components/say-undo";
import { amountText, money } from "@/modules/money/format";

export type Splitting = {
  id: string;
  merchant: string;
  /** What was paid, as a positive amount. */
  paid: number;
  currency: string;
  /** What friends owe of it already. */
  friendsPart: number | null;
  /** Its own category is "Split with friends" too. */
  unsorted: boolean;
};

const PEOPLE = [2, 3, 4, 5, 6];
const cents = (n: number) => Math.round(n * 100) / 100;

/** Asks how much of a payment is the person's own, evenly or by the amount. */
export function SplitDialog({ payment, onClose }: { payment: Splitting; onClose: () => void }) {
  const { id, merchant, paid, currency, friendsPart, unsorted } = payment;
  const { error, pending, save, setError } = useSave();
  const [share, setShare] = useState<number | null>(cents(friendsPart === null ? paid / 2 : paid - friendsPart));
  const people = PEOPLE.find((n) => share === cents(paid / n));
  const fits = share !== null && share >= 0 && share < paid;

  function submit(next: number | null) {
    save(async () => {
      const result = await splitPayment(id, next);
      if (result.ok) {
        sayWithNote(next === null ? "No longer split" : `Your share is ${money(next, currency)}`, result.data.undo);
        onClose();
      }
      return result;
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      {/* Outside the page, so it says whose colour it has. */}
      <DialogContent data-tab="money" className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Split with friends</DialogTitle>
          <DialogDescription>
            You paid {money(paid, currency)} to {merchant}.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (fits) submit(share);
            else setError("Your share has to be less than what you paid.");
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Text weight="semibold">How many people, with you?</Text>
            <SegmentedControl
              label="How many people, with you?"
              layout="fill"
              value={people ? String(people) : ""}
              onChange={(n) => {
                setError(null);
                setShare(cents(paid / Number(n)));
              }}
            >
              {PEOPLE.map((n) => (
                <SegmentedControlItem key={n} value={String(n)} label={String(n)} />
              ))}
            </SegmentedControl>
          </div>
          <NumberInput
            label="Your share"
            size="lg"
            units={currency}
            min={0}
            step={0.01}
            formatValue={(n) => amountText(n, currency)}
            value={share}
            onChange={(n) => {
              setError(null);
              setShare(n);
            }}
          />
          <Text type="supporting" color="secondary">
            {fits
              ? `The other ${money(cents(paid - share), currency)} counts under Split with friends until they pay you back.`
              : "The rest counts under Split with friends until they pay you back."}
            {unsorted && " So does your share, until you pick another category for this payment."}
          </Text>
          {error && <Banner status="error" title={error} />}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" label="Split it" variant="primary" size="lg" isLoading={pending} />
            {friendsPart !== null && (
              <Button label="Don't split" variant="ghost" size="lg" isDisabled={pending} onClick={() => submit(null)} />
            )}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
