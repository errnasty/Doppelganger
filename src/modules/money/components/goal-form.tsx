"use client";

import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { DateInput, type DateInputProps } from "@astryxdesign/core/DateInput";
import { Heading } from "@astryxdesign/core/Heading";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Link } from "@astryxdesign/core/Link";
import { RadioList, RadioListItem } from "@astryxdesign/core/RadioList";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { useConfirm } from "@/components/ui/app-dialogs";
import { Screen } from "@/components/screen";
import { SaveButton } from "@/components/save-button";
import { useSave } from "@/components/use-save";
import { fullDay } from "@/lib/days";
import { deleteGoal, saveGoal } from "@/modules/money/actions";
import { GoalGlobe } from "@/modules/money/components/goal-globe";
import { isOwed } from "@/modules/money/format";
import type { Account, Goal } from "@/modules/money/store";

type IsoDate = NonNullable<DateInputProps["value"]>;
const BY_HAND = "hand";

/** Adds a savings goal, or changes one. */
export function GoalForm({
  goal,
  others,
  accounts,
  currency,
  today,
}: {
  goal: Goal | null;
  /** The person's other goals, which may share an account. */
  others: Goal[];
  accounts: Account[];
  currency: string;
  today: string;
}) {
  const confirm = useConfirm();
  const { error, pending, saved: done, save } = useSave();
  const [name, setName] = useState(goal?.name ?? "");
  const [target, setTarget] = useState<number | null>(goal?.target ?? null);
  const [due, setDue] = useState(goal?.due ?? null);
  const [from, setFrom] = useState(goal?.accountId ?? BY_HAND);
  const [saved, setSaved] = useState<number | null>(goal && !goal.accountId ? goal.saved : null);
  const holds = accounts.filter((a) => a.id === goal?.accountId || (!a.closed && !isOwed(a.kind)));
  const account = holds.find((a) => a.id === from);
  const units = account?.currency ?? currency;
  const sharing = account ? others.filter((g) => g.accountId === account.id).map((g) => g.name) : [];

  function submit(e: React.FormEvent) {
    e.preventDefault();
    save(
      () => saveGoal(goal?.id ?? null, { name, target: target ?? 0, due, accountId: account?.id ?? null, saved: account ? 0 : (saved ?? 0) }),
      "/money",
      { tick: true },
    );
  }

  async function remove() {
    if (!goal) return;
    const sure = await confirm({
      title: `Delete ${goal.name}?`,
      body: "Only the goal goes. Your accounts and payments stay as they are.",
      confirmLabel: "Delete",
      destructive: true,
    });
    if (sure) save(() => deleteGoal(goal.id), "/money");
  }

  return (
    <Screen>
      <Heading level={1}>{goal ? goal.name : "Add a savings goal"}</Heading>
      {goal && <GoalGlobe goal={goal} today={today} />}
      <form onSubmit={submit} className="flex flex-col gap-4">
        <TextInput label="Name" placeholder="Trip to Japan" value={name} onChange={setName} />
        <div className="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0">
          <NumberInput label="How much" units={units} hasClear min={0} step={0.01} value={target} onChange={setTarget} />
          <DateInput
            label="By when"
            isOptional
            hasClear
            width="100%"
            format={fullDay}
            min={(goal?.due && goal.due < today ? goal.due : today) as IsoDate}
            value={(due ?? undefined) as IsoDate | undefined}
            onChange={(v) => setDue(v ?? null)}
          />
        </div>
        {holds.length > 0 ? (
          <RadioList
            label="Where are you saving it?"
            description="Connect an account and the goal goes up and down with it: from bank alerts, files you import and transfers."
            value={from}
            onChange={setFrom}
          >
            {holds.map((a) => (
              <RadioListItem key={a.id} value={a.id} label={a.name} />
            ))}
            <RadioListItem value={BY_HAND} label="Somewhere else" description="You type in how much there is." />
          </RadioList>
        ) : (
          <Text color="secondary">
            <Link href="/money/accounts/new">Add the account</Link> you save in, and the goal can follow it by itself.
          </Text>
        )}
        {sharing.length > 0 && (
          <Banner
            status="info"
            title={`${sharing.join(" and ")} ${sharing.length === 1 ? "uses" : "use"} this account too`}
            description="They share what's in it, so nothing counts twice. The one due first fills up first."
          />
        )}
        {!account && <NumberInput label="Saved so far" units={units} hasClear min={0} step={0.01} value={saved} placeholder="0" onChange={setSaved} />}
        {error && <Banner status="error" title={error} />}
        <SaveButton type="submit" label={goal ? "Save" : "Add goal"} variant="primary" size="lg" pending={pending} saved={done} />
      </form>
      {goal && (
        <div>
          <Button label="Delete" variant="ghost" isDisabled={pending} onClick={() => void remove()} />
        </div>
      )}
    </Screen>
  );
}
