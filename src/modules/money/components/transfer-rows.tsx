"use client";

import { ArrowRight } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { useSave } from "@/components/use-save";
import { dayLabel, fullDay } from "@/lib/days";
import { joinPayments, keepApart, separatePayments, setOtherAccount } from "@/modules/money/actions";
import { movable } from "@/modules/money/components/movable";
import { sayWithNote } from "@/modules/money/components/say-undo";
import { money } from "@/modules/money/format";
import type { listHalfMoves, MaybeMove, OneSide } from "@/modules/money/lib/transfers/link";
import type { Account } from "@/modules/money/store";

/** Two payments for the same amount in two accounts: one move, or not? */
export function MaybeRow({ move: { out, into }, names }: { move: MaybeMove; names: Map<string, string> }) {
  const { error, pending, save } = useSave();
  const side = (s: OneSide) => (
    <span className="flex min-w-0 flex-col">
      <Text maxLines={1}>{names.get(s.accountId)}</Text>
      <Text type="supporting" color="secondary" maxLines={1}>
        {s.merchant}
      </Text>
      <Text type="supporting" color="secondary">
        {dayLabel(s.day)}
      </Text>
    </span>
  );
  return (
    <Card padding={4}>
      <section aria-label="A transfer?" className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <Text weight="semibold">Did you move this between your accounts?</Text>
          <span className="shrink-0">
            <Text hasTabularNumbers>{money(into.amount, into.currency)}</Text>
          </span>
        </div>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          {side(out)}
          <ArrowRight aria-label="to" className="size-4 text-muted-foreground" />
          {side(into)}
        </div>
        {error && <Banner status="error" title={error} />}
        <div className="flex flex-wrap gap-2">
          <Button
            label="Yes, a transfer"
            isLoading={pending}
            onClick={() => save(() => joinPayments(out.id, into.id), ({ undo }) => sayWithNote("Saved as a transfer", undo))}
          />
          <Button label="No" variant="ghost" isDisabled={pending} onClick={() => save(() => keepApart([out.id, into.id]))} />
        </div>
      </section>
    </Card>
  );
}

function PickAccount({ id, out, choices, label, hidden }: { id: string; out: boolean; choices: Account[]; label: string; hidden?: boolean }) {
  const { error, pending, save } = useSave();
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <Selector
        label={label}
        isLabelHidden={hidden}
        size="lg"
        placeholder="Pick the account"
        options={choices.map((a) => ({ value: a.id, label: a.name }))}
        value=""
        isDisabled={pending}
        onChange={(accountId) =>
          accountId &&
          save(
            () => setOtherAccount(id, accountId),
            ({ undo }) => sayWithNote(`Moved ${out ? "to" : "from"} ${choices.find((a) => a.id === accountId)?.name}`, undo),
          )
        }
      />
      {error && <Banner status="error" title={error} />}
    </div>
  );
}

const asks = (out: boolean) => (out ? "Which account did it go to?" : "Which account did it come from?");

/** The bank said it was a move, but the app doesn't know the other account yet. */
export function HalfMoveRow({ move: m, accounts }: { move: Awaited<ReturnType<typeof listHalfMoves>>[number]; accounts: Account[] }) {
  const { pending, save } = useSave();
  const out = m.amount < 0;
  const own = accounts.find((a) => a.id === m.accountId);
  return (
    <Card padding={4}>
      <section aria-label={asks(out)} className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <span className="flex min-w-0 flex-col">
            <Text weight="semibold">{asks(out)}</Text>
            <Text type="supporting" color="secondary">
              {[`${out ? "From" : "To"} ${own?.name}`, m.ending && `the other ends in ${m.ending}`, dayLabel(m.day)].filter(Boolean).join(" · ")}
            </Text>
          </span>
          <span className="shrink-0">
            <Text hasTabularNumbers>{money(Math.abs(m.amount), m.currency)}</Text>
          </span>
        </div>
        <div className="flex items-start gap-2">
          <PickAccount id={m.id} out={out} hidden label={asks(out)} choices={movable(accounts, { id: m.accountId, currency: m.currency })} />
          <Button label="Not in this app" variant="ghost" size="lg" isDisabled={pending} onClick={() => save(() => keepApart([m.id]))} />
        </div>
        <Text type="supporting" color="secondary">It&apos;s remembered, so the next one is done for you.</Text>
      </section>
    </Card>
  );
}

export type MoveState = {
  id: string;
  out: boolean;
  /** The other side, once it's known. */
  other: { id: string; day: string; account: string } | null;
  /** Accounts it could have gone to. */
  choices: Account[];
};

/** On one payment: where the other side of a move is, or a way to say so. */
export function MoveNote({ move: { id, out, other, choices }, open }: { move: MoveState; /** The other side's page. */ open: string | null }) {
  const { error, pending, save } = useSave();
  if (!other) return choices.length ? <PickAccount id={id} out={out} choices={choices} label={asks(out)} /> : null;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <Text>
          Moved {out ? "to" : "from"} {other.account} on {fullDay(other.day)}
        </Text>
        <div className="flex gap-1">
          {open && <Button label="Other side" href={open} />}
          <Button
            label="Not a transfer"
            variant="ghost"
            isDisabled={pending}
            onClick={() => save(() => separatePayments(id), ({ undo }) => sayWithNote("No longer a transfer", undo))}
          />
        </div>
      </div>
      {error && <Banner status="error" title={error} />}
    </div>
  );
}
