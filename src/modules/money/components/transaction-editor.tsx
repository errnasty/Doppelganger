"use client";

import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { DateInput, type DateInputProps } from "@astryxdesign/core/DateInput";
import { Heading } from "@astryxdesign/core/Heading";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { useConfirm } from "@/components/ui/app-dialogs";
import { Screen } from "@/components/screen";
import { deleteTransaction, saveTransaction } from "@/modules/money/actions";
import { amountText } from "@/modules/money/format";
import { categoryOptions } from "@/modules/money/components/category-options";
import { fullDay } from "@/lib/days";
import { useSave } from "@/components/use-save";
import type { Account, Category } from "@/modules/money/store";

type IsoDate = NonNullable<DateInputProps["value"]>;

export type Draft = {
  accountId: string;
  day: string;
  amount: number | null;
  merchant: string;
  categoryId: string | null;
  note: string | null;
};

export function TransactionEditor({
  from,
  draft,
  bankText,
  hint,
  accounts,
  categories,
  today,
  back,
}: {
  /** What is being saved: nothing yet, a transaction, or a waiting email. */
  from: { transaction?: string; email?: string };
  draft: Draft;
  bankText: string | null;
  hint: string | null;
  accounts: Account[];
  categories: Category[];
  today: string;
  back: string;
}) {
  const confirm = useConfirm();
  const { error, pending, save, setError } = useSave();
  const [value, setValue] = useState(draft);
  const [out, setOut] = useState((draft.amount ?? -1) < 0);
  const [size, setSize] = useState(draft.amount === null ? null : Math.abs(draft.amount));
  const [always, setAlways] = useState(false);
  const set = (change: Partial<Draft>) => setValue((v) => ({ ...v, ...change }));
  const currency = accounts.find((a) => a.id === value.accountId)?.currency;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!size) return setError("Enter an amount.");
    save(() => saveTransaction(from, { ...value, amount: out ? -size : size }, always), back);
  }

  async function remove() {
    const sure = await confirm({
      title: "Delete this transaction?",
      body: "The account's balance changes back.",
      confirmLabel: "Delete",
      destructive: true,
    });
    if (sure) save(() => deleteTransaction(from.transaction!), back);
  }

  return (
    <Screen>
      <Heading level={1}>{from.transaction ? "Transaction" : "Add a transaction"}</Heading>
      {hint && <Banner status="info" title={hint} />}
      <form onSubmit={submit} className="flex flex-col gap-4">
        <SegmentedControl label="Direction" value={out ? "out" : "in"} onChange={(v) => setOut(v === "out")} layout="fill">
          <SegmentedControlItem value="out" label="Money out" />
          <SegmentedControlItem value="in" label="Money in" />
        </SegmentedControl>
        <NumberInput label="Amount" size="lg" units={currency} min={0} step={0.01} formatValue={(n) => amountText(n, currency ?? "SGD")} value={size} onChange={setSize} />
        <TextInput
          label={out ? "Paid to" : "From"}
          size="lg"
          value={value.merchant}
          onChange={(merchant) => set({ merchant })}
        />
        <Selector
          label="Category"
          size="lg"
          hasSearch
          placeholder="Pick a category"
          options={categoryOptions(categories)}
          value={value.categoryId ?? ""}
          onChange={(categoryId) => set({ categoryId })}
        />
        {bankText && value.categoryId && (
          <CheckboxInput
            label="Always use this name and category"
            description={`For anything your bank calls “${bankText}”.`}
            value={always}
            onChange={setAlways}
          />
        )}
        <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0 max-[430px]:grid-cols-1">
          <Selector
            label="Account"
            placeholder="Pick one"
            options={accounts.map((a) => ({ value: a.id, label: a.name }))}
            value={value.accountId}
            onChange={(accountId) => set({ accountId })}
          />
          <DateInput label="Date" width="100%" format={fullDay} value={value.day as IsoDate} max={today as IsoDate} onChange={(day) => day && set({ day })} />
        </div>
        <TextInput label="Note" isOptional value={value.note ?? ""} onChange={(note) => set({ note })} />
        {error && <Banner status="error" title={error} />}
        <Button type="submit" label="Save" variant="primary" size="lg" isLoading={pending} />
      </form>
      {from.transaction && (
        <div className="flex items-center justify-between gap-3">
          <Text type="supporting" color="secondary">
            {bankText ? `Your bank wrote: ${bankText}` : ""}
          </Text>
          <Button label="Delete" variant="ghost" isDisabled={pending} onClick={() => void remove()} />
        </div>
      )}
    </Screen>
  );
}
