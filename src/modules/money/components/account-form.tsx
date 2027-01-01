"use client";

import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { useConfirm } from "@/components/ui/app-dialogs";
import { Screen } from "@/components/screen";
import { createAccount, deleteAccount, updateAccount } from "@/modules/money/actions";
import { SaveButton } from "@/components/save-button";
import { useSave } from "@/components/use-save";
import { fullDay } from "@/lib/days";
import { CURRENCIES, isOwed, KINDS, money, splitEndings } from "@/modules/money/format";
import { sameAccount } from "@/modules/money/lib/same-account";
import type { Account } from "@/modules/money/store";

export function AccountForm({
  account,
  balance,
  currency: defaultCurrency,
  forTransaction = false,
  others = [],
}: {
  account: Account | null;
  /** Today's worked-out balance, for an existing account. */
  balance: number | null;
  currency: string;
  /** Sent here from "Add a payment", which goes on once there's an account. */
  forTransaction?: boolean;
  /** The accounts there are already, closed ones too, so none is added twice. */
  others?: Account[];
}) {
  const confirm = useConfirm();
  const { error, pending, saved, save } = useSave();
  const [name, setName] = useState(account?.name ?? "");
  const [kind, setKind] = useState<string>(account?.kind ?? "cash");
  const [currency, setCurrency] = useState(account?.currency ?? defaultCurrency);
  const [endings, setEndings] = useState(account?.last4.join(", ") ?? "");
  const [typed, setTyped] = useState<number | null>(null);
  const owed = isOwed(kind);
  const twin = account ? undefined : sameAccount(others, { name, currency, last4: splitEndings(endings) });
  const signedBalance = typed === null ? null : owed ? -typed : typed;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const last4 = splitEndings(endings);
    if (account) {
      save(
        () => updateAccount(account.id, { name, last4, closed: account.closed, balance: signedBalance }),
        "/money",
        { tick: true },
      );
    } else {
      save(
        () => createAccount({ name, kind: kind as Account["kind"], currency, last4, balance: signedBalance ?? 0 }),
        forTransaction ? "/money/transactions/new" : "/money",
        { tick: true },
      );
    }
  }

  const setClosed = (a: Account, closed: boolean, balance: number | null = null) =>
    save(() => updateAccount(a.id, { name: a.name, last4: a.last4, closed, balance }), "/money");

  async function close() {
    if (!account) return;
    const sure = await confirm({
      title: `Close ${account.name}?`,
      body: "It leaves your net worth from today. Its payments stay, and you can reopen it under Accounts.",
      confirmLabel: "Close account",
    });
    if (sure) setClosed(account, true);
  }

  async function remove() {
    if (!account) return;
    const sure = await confirm({
      title: `Delete ${account.name}?`,
      body: `Its payments go with it, and your net worth history changes. ${
        account.fromBroker ? "While your broker is connected, its next update brings the account back. To keep it out, close it instead." : "If you only stopped using it, close it instead."
      }`,
      confirmLabel: "Delete",
      destructive: true,
    });
    if (sure) save(() => deleteAccount(account.id), "/money");
  }

  return (
    <Screen>
      <Heading level={1}>{account ? account.name : "Add an account"}</Heading>
      {forTransaction && <Text color="secondary">Every payment belongs to an account, so add one first. Then you go on to the payment.</Text>}
      {account?.closed && (
        <Text color="secondary">{account.closedOn ? `Closed on ${fullDay(account.closedOn)}` : "Closed"}. Not in your net worth.</Text>
      )}
      {account && !account.closed && balance !== null && (
        <Text type="display-3" hasTabularNumbers>
          {money(balance, account.currency)}
        </Text>
      )}
      <form onSubmit={submit} className="flex flex-col gap-4">
        <TextInput label="Name" placeholder="DBS Multiplier" value={name} onChange={setName} />
        {!account && (
          <div className="grid grid-cols-[1fr_7rem] gap-3">
            <Selector label="Type" options={KINDS} value={kind} onChange={setKind} />
            <Selector label="Currency" options={CURRENCIES} value={currency} onChange={setCurrency} hasSearch />
          </div>
        )}
        {!account?.fromBroker && !account?.closed && (
          <NumberInput
            label={account ? "Correct the balance" : owed ? "Owed today" : "Balance today"}
            description={
              account
                ? `Only if the figure above is wrong. Type what ${owed ? "you owe" : "it holds"} now.`
                : undefined
            }
            isOptional={!!account}
            units={currency}
            hasClear
            step={0.01}
            value={typed}
            onChange={setTyped}
          />
        )}
        {(kind === "cash" || kind === "card") && (
          <TextInput
            label="Last 4 digits"
            description="Of the card and the account, separated by a comma. This is how a bank alert finds its account."
            isOptional
            placeholder="1234, 5678"
            value={endings}
            onChange={setEndings}
          />
        )}
        {twin && (
          <Banner
            status="warning"
            title={twin.closed ? `You closed ${twin.name} before` : `You already have ${twin.name}`}
            description={twin.closed ? "Reopen it to keep its payments in one place." : "Adding it again would count its money twice."}
            endContent={
              twin.closed ? (
                <Button label="Reopen it" isDisabled={pending} onClick={() => setClosed(twin, false, isOwed(twin.kind) === owed ? signedBalance : null)} />
              ) : (
                <Button label="Open it" href={`/money/accounts/${twin.id}`} />
              )
            }
          />
        )}
        {!account && kind === "investment" && others.some((a) => a.fromBroker && !a.closed) && (
          <Banner
            status="info"
            title="A connected broker is already in Money"
            description={`${others.filter((a) => a.fromBroker && !a.closed).map((a) => a.name).join(", ")}. Only add an account that isn't one of these.`}
          />
        )}
        {error && <Banner status="error" title={error} />}
        <SaveButton type="submit" label={account ? "Save" : "Add account"} variant="primary" size="lg" pending={pending} saved={saved} />
      </form>
      {account && (
        <div className="flex flex-wrap gap-2">
          <Button label="See payments" href={`/money/transactions?account=${account.id}`} />
          <Button
            label={account.closed ? "Reopen account" : "Close account"}
            variant="ghost"
            isDisabled={pending}
            onClick={() => (account.closed ? setClosed(account, false) : void close())}
          />
          <Button label="Delete" variant="ghost" isDisabled={pending} onClick={() => void remove()} />
        </div>
      )}
    </Screen>
  );
}
