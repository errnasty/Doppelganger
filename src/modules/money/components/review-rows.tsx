"use client";

import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { dayLabel, fullDay } from "@/lib/days";
import { dismissEmail, fileTransactions, saveTransaction } from "@/modules/money/actions";
import { sayWithNote } from "@/modules/money/components/say-undo";
import { categoryOptions } from "@/modules/money/components/category-options";
import { useSave } from "@/components/use-save";
import { money, signed } from "@/modules/money/format";
import type { Place } from "@/modules/money/lib/review";
import type { Category, Transaction, WaitingEmail } from "@/modules/money/store";

const nameOf = (categories: Category[], id: string | null) => categories.find((c) => c.id === id)?.name ?? "no category";

/** A booked transaction that only needs filing: choosing a category saves it. */
export function ReviewRow({
  transaction: t,
  account,
  categories,
}: {
  transaction: Transaction;
  account: string;
  categories: Category[];
}) {
  const { error, pending, save } = useSave();
  const file = (categoryId: string | null) =>
    save(
      () =>
        saveTransaction(
          { transaction: t.id },
          { accountId: t.accountId, day: t.day, amount: t.amount, merchant: t.merchant, categoryId, note: t.note },
          false,
        ),
      ({ undo }) => sayWithNote(`${t.merchant}: now in ${nameOf(categories, categoryId)}`, undo),
    );
  return (
    <Card padding={4}>
      <section aria-label={t.merchant} className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <span className="flex min-w-0 flex-col">
            <Text weight="semibold">{t.merchant}</Text>
            <Text type="supporting" color="secondary">
              {[dayLabel(t.day), account].join(" · ")}
            </Text>
          </span>
          <span className="shrink-0">
            <Text hasTabularNumbers>{signed(t.amount, t.currency)}</Text>
          </span>
        </div>
        {t.source === "email" && t.originalAmount !== null && t.originalCurrency && (
          <Text type="supporting" color="secondary">
            Estimated from {money(Math.abs(t.originalAmount), t.originalCurrency)}. Edit it if your bank charged
            something else.
          </Text>
        )}
        {error && <Banner status="error" title={error} />}
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <Selector
              label={`Category for ${t.merchant}`}
              isLabelHidden
              size="lg"
              hasSearch
              placeholder="Pick a category"
              options={categoryOptions(categories)}
              value={t.categoryId ?? ""}
              isDisabled={pending}
              onChange={file}
            />
          </div>
          {t.categoryId && <Button label="Looks right" size="lg" isLoading={pending} onClick={() => file(t.categoryId)} />}
          <Button label="Edit" variant="ghost" size="lg" href={`/money/transactions/${t.id}?review=1`} />
        </div>
      </section>
    </Card>
  );
}

/** Several transactions at one place: one answer files them all. */
export function PlaceRow({ place: p, categories }: { place: Place; categories: Category[] }) {
  const { error, pending, save } = useSave();
  return (
    <Card padding={4}>
      <section aria-label={p.merchant} className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <span className="flex min-w-0 flex-col">
            <Text weight="semibold">{p.merchant}</Text>
            <Text type="supporting" color="secondary">
              {p.ids.length} payments, {p.from === p.to ? fullDay(p.from) : `${fullDay(p.from)} to ${fullDay(p.to)}`}
            </Text>
          </span>
          <span className="shrink-0">
            <Text hasTabularNumbers>{signed(p.total, p.currency)}</Text>
          </span>
        </div>
        {error && <Banner status="error" title={error} />}
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <Selector
              label={`Category for all ${p.ids.length} at ${p.merchant}`}
              isLabelHidden
              size="lg"
              hasSearch
              placeholder={`Pick for all ${p.ids.length}`}
              options={categoryOptions(categories)}
              value=""
              isDisabled={pending}
              onChange={(categoryId) =>
                categoryId &&
                save(
                  () => fileTransactions(p.ids, categoryId),
                  ({ undo }) => sayWithNote(`${p.ids.length} at ${p.merchant}: now in ${nameOf(categories, categoryId)}`, undo),
                )
              }
            />
          </div>
          <Button label="See them" variant="ghost" size="lg" href={`/money/transactions?q=${encodeURIComponent(p.merchant)}`} />
        </div>
      </section>
    </Card>
  );
}

/** An email that couldn't be booked by itself. It is in no balance yet. */
export function WaitingRow({ email }: { email: WaitingEmail }) {
  const { error, pending, save } = useSave();
  const { parsed, twin } = email;
  return (
    <Card padding={4}>
      <section aria-label={email.subject || "Email"} className="flex flex-col gap-3">
        <div className="flex flex-col">
          <Text weight="semibold">
            {parsed ? `${parsed.description}: ${signed(parsed.amount, parsed.currency)}` : email.subject || "An email we couldn't read"}
          </Text>
          <Text type="supporting" color="secondary">
            {twin
              ? `This may be here already, as ${twin.merchant} on ${dayLabel(twin.day)}.`
              : parsed?.back
                ? "The bank gave this back, but the payment itself isn't here."
              : parsed?.last4
                ? `Which account ends in ${parsed.last4}?`
                : `From ${email.sender}`}
          </Text>
        </div>
        {!parsed && email.excerpt && (
          <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded-md bg-muted p-3 text-xs">{email.excerpt}</pre>
        )}
        {!parsed && !email.excerpt && (
          <Text color="secondary">It came on {dayLabel(email.receivedAt.toISOString().slice(0, 10))}. Emails are only kept for a month, so look for it in your mail.</Text>
        )}
        {error && <Banner status="error" title={error} />}
        <div className="flex flex-wrap gap-2">
          {twin ? (
            <>
              <Button label="It's the same one" isLoading={pending} onClick={() => save(() => dismissEmail(email.id))} />
              <Button label="Add it too" variant="ghost" href={`/money/transactions/new?email=${email.id}`} />
            </>
          ) : (
            <>
              <Button label="Add it" href={`/money/transactions/new?email=${email.id}`} />
              <Button label="Not a payment" variant="ghost" isLoading={pending} onClick={() => save(() => dismissEmail(email.id))} />
            </>
          )}
        </div>
      </section>
    </Card>
  );
}
