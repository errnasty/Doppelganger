"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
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
import { deleteTransaction, dismissEmail, moveMoney, saveTransaction } from "@/modules/money/actions";
import { amountText, money, signed } from "@/modules/money/format";
import { categoryOptions } from "@/modules/money/components/category-options";
import { fullDay } from "@/lib/days";
import { Resumed } from "@/components/resumed";
import { useDraft } from "@/components/use-draft";
import { SaveButton } from "@/components/save-button";
import { useSave } from "@/components/use-save";
import { movable } from "@/modules/money/components/movable";
import { MoveNote, type MoveState } from "@/modules/money/components/transfer-rows";
import { SplitDialog, type Splitting } from "@/modules/money/components/split-dialog";
import { sayWithNote } from "@/modules/money/components/say-undo";
import { arrive } from "@/lib/ui/arrivals";
import { dropDraft, storing } from "@/lib/ui/drafts";
import type { Account, Category, Twin } from "@/modules/money/store";

const TRANSACTION = "transaction";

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
  beside = false,
  canUndo = false,
  split = null,
  move = null,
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
  /** Open beside the list. */
  beside?: boolean;
  /** Deleting it can be undone, so there's nothing to ask first. */
  canUndo?: boolean;
  /** The payment as it's saved, when it can be split. */
  split?: Splitting | null;
  /** Where the other side is, for money moved between the person's own accounts. */
  move?: MoveState | null;
}) {
  const [splitting, setSplitting] = useState(false);
  const confirm = useConfirm();
  const router = useRouter();
  const { error, pending, saved, save, setError } = useSave();
  const [value, setValue] = useState(draft);
  const [out, setOut] = useState((draft.amount ?? -1) < 0);
  const [size, setSize] = useState(draft.amount === null ? null : Math.abs(draft.amount));
  const [always, setAlways] = useState(false);
  /** The payment this looks like, until something here changes. */
  const [twin, setTwin] = useState<Twin | null>(null);
  const set = (change: Partial<Draft>) => {
    setTwin(null);
    setValue((v) => ({ ...v, ...change }));
  };
  const account = accounts.find((a) => a.id === value.accountId);
  const currency = account?.currency;
  /** Between two accounts of their own, by hand. */
  const [moving, setMoving] = useState(false);
  const [to, setTo] = useState("");
  const places = account ? movable(accounts, account) : [];

  // Only one added by hand is kept: the others are already stored somewhere.
  const byHand = !from.transaction && !from.email;
  const [resumed, setResumed] = useState(false);
  const typed = size || value.merchant || value.categoryId || value.note;
  useDraft(
    TRANSACTION,
    typed ? { value, out, size } : null,
    (left) => {
      setValue({
        ...left.value,
        accountId: accounts.some((a) => a.id === left.value.accountId) ? left.value.accountId : draft.accountId,
        categoryId: categories.some((c) => c.id === left.value.categoryId) ? left.value.categoryId : null,
      });
      setOut(left.out);
      setSize(left.size);
      setResumed(true);
    },
    byHand,
  );

  function startOver() {
    setValue(draft);
    setOut(true);
    setSize(null);
    setError(null);
    setResumed(false);
  }

  function submit(anyway = false) {
    if (!size) return setError("Enter an amount.");
    if (moving) {
      if (!places.some((a) => a.id === to)) return setError("Pick the account it went to.");
      return save(
        () => moveMoney({ from: value.accountId, to, day: value.day, amount: size, note: value.note }, anyway),
        ({ twin, added }) => {
          if (twin) return setTwin(twin);
          dropDraft(TRANSACTION);
          if (added) arrive(added);
          return back;
        },
        { tick: true },
      );
    }
    save(
      async () => {
        const send = () => saveTransaction({ ...from, anyway }, { ...value, amount: out ? -size : size }, always);
        const result = await (byHand ? storing(TRANSACTION, send) : send());
        if (result.ok && !result.data.twin && byHand) dropDraft(TRANSACTION);
        return result;
      },
      ({ twin, added, undo }) => {
        if (twin) return setTwin(twin);
        if (added) arrive(added);
        const filed = value.categoryId !== draft.categoryId && categories.find((c) => c.id === value.categoryId);
        if (undo && filed) sayWithNote(`Now in ${filed.name}`, undo);
        return back;
      },
      { tick: true },
    );
  }

  /** It was here already, so what's typed isn't needed, and an email about it is settled. */
  function leave() {
    if (byHand) dropDraft(TRANSACTION);
    if (from.email) save(() => dismissEmail(from.email!), back);
    else router.push(back);
  }

  async function remove() {
    const sure =
      canUndo ||
      (await confirm({
        title: "Delete this payment?",
        body: "The account's balance changes back.",
        confirmLabel: "Delete",
        destructive: true,
      }));
    if (!sure) return;
    save(
      () => deleteTransaction(from.transaction!),
      ({ undo }) => {
        sayWithNote("Payment deleted", undo);
        return back;
      },
    );
  }

  return (
    <Screen close={beside ? back : undefined}>
      <Heading level={beside ? 2 : 1}>{from.transaction ? "Payment" : "Add a payment"}</Heading>
      {resumed && <Resumed form={TRANSACTION} what="This isn't saved yet." where="Payments" onStartOver={startOver} />}
      {hint && <Banner status="info" title={hint} />}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex flex-col gap-4"
      >
        <SegmentedControl label="Direction" value={moving ? "move" : out ? "out" : "in"} onChange={(v) => {
            setTwin(null);
            setError(null);
            setMoving(v === "move");
            // Money rarely leaves a card for another account.
            const cash = accounts.find((a) => a.kind === "cash");
            if (v === "move" && account?.kind !== "cash" && cash) set({ accountId: cash.id });
            if (v !== "move") setOut(v === "out");
          }} layout="fill">
          <SegmentedControlItem value="out" label="Money out" />
          <SegmentedControlItem value="in" label="Money in" />
          {byHand && accounts.length > 1 && <SegmentedControlItem value="move" label="Transfer" />}
        </SegmentedControl>
        <NumberInput label="Amount" size="lg" units={currency} min={0} step={0.01} formatValue={(n) => amountText(n, currency ?? "SGD")} value={size} onChange={(n) => {
            setTwin(null);
            setSize(n);
          }} />
        {!moving && <TextInput
          label={out ? "Paid to" : "From"}
          size="lg"
          value={value.merchant}
          onChange={(merchant) => set({ merchant })}
        />}
        {!moving && <Selector
          label="Category"
          size="lg"
          hasSearch
          placeholder="Pick a category"
          options={categoryOptions(categories)}
          value={value.categoryId ?? ""}
          onChange={(categoryId) => set({ categoryId })}
        />}
        {bankText && value.categoryId && !move?.other && (
          <CheckboxInput
            label="Always use this name and category"
            description={`For anything your bank calls “${bankText}”.`}
            value={always}
            onChange={setAlways}
          />
        )}
        <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0 max-[430px]:grid-cols-1">
          <Selector
            label={moving ? "From" : "Account"}
            placeholder="Pick one"
            options={accounts.map((a) => ({ value: a.id, label: a.name }))}
            value={value.accountId}
            onChange={(accountId) => set({ accountId })}
          />
          {moving && (
            <Selector
              label="To"
              placeholder={places.length ? "Pick one" : `No other account in ${currency}`}
              isDisabled={!places.length}
              options={places.map((a) => ({ value: a.id, label: a.name }))}
              value={to}
              onChange={(id) => {
                setTwin(null);
                setTo(id);
              }}
            />
          )}
          <DateInput label="Date" width="100%" format={fullDay} value={value.day as IsoDate} max={today as IsoDate} onChange={(day) => day && set({ day })} />
        </div>
        <TextInput label="Note" isOptional value={value.note ?? ""} onChange={(note) => set({ note })} />
        {error && <Banner status="error" title={error} />}
        {twin ? (
          <>
            <div role="status">
              <Banner
                status="warning"
                title="This may be here already"
                description={`${twin.merchant}, ${signed(twin.amount, twin.currency)}, ${fullDay(twin.day)}. Add this one only if you paid twice.`}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button label="Add it anyway" size="lg" isLoading={pending} onClick={() => submit(true)} />
              <Button label="Don't add it" variant="ghost" size="lg" isDisabled={pending} onClick={leave} />
            </div>
          </>
        ) : (
          <SaveButton type="submit" label="Save" variant="primary" size="lg" pending={pending} saved={saved} />
        )}
      </form>
      {split && (
        <div className="flex items-center justify-between gap-3">
          <Text color={split.friendsPart === null ? "secondary" : undefined}>
            {split.friendsPart === null
              ? "Paid for friends too?"
              : `Your share is ${money(split.paid - split.friendsPart, split.currency)}`}
          </Text>
          <Button label={split.friendsPart === null ? "Split" : "Change"} isDisabled={pending} onClick={() => setSplitting(true)} />
        </div>
      )}
      {move && <MoveNote move={move} open={move.other && (beside ? `/money/transactions?open=${move.other.id}` : `/money/transactions/${move.other.id}`)} />}
      {split && splitting && <SplitDialog payment={split} onClose={() => setSplitting(false)} />}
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
