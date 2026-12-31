"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Minus, Plus } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { MoreMenu } from "@astryxdesign/core/MoreMenu";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Collapse } from "@/components/collapse";
import { Meter } from "@/components/meter";
import { Roll } from "@/components/roll";
import { Screen } from "@/components/screen";
import { useConfirm } from "@/components/ui/app-dialogs";
import { Button as IconButton } from "@/components/ui/button";
import { useSave } from "@/components/use-save";
import { explainFailure } from "@/lib/problems/browser";
import { sayWithUndo } from "@/lib/ui/undo";
import { budgetColour } from "@/lib/ui/budget";
import { cn } from "@/lib/utils";
import { addCategory, changeBudget, deleteCategory, saveCurrency, setBudgets } from "@/modules/money/actions";
import { CURRENCIES, money, monthLabel, monthName, signed } from "@/modules/money/format";
import { nudge } from "@/modules/money/lib/baseline";
import type { BudgetRow, Budgets, Category } from "@/modules/money/store";

const KINDS = [
  { value: "expense", label: "Spending" },
  { value: "giving", label: "Giving" },
  { value: "income", label: "Income" },
  { value: "transfer", label: "Between accounts" },
];
const ABOUT: Partial<Record<Category["kind"], string>> = {
  giving: "Not counted as spending. It has its own total.",
  transfer: "Not counted as income or spending.",
};
const MONTHS = ["now", "next"] as const;
type Which = (typeof MONTHS)[number];

/** Taps on + and − this close together are saved as one. */
const SETTLED_MS = 400;
const cents = (n: number) => Math.round(n * 100) / 100;
const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);

/**
 * What each category may cost. The base budget starts from what the past months
 * came to, and holds every month; + and − move it for one month only.
 */
export function BudgetsScreen({ data }: { data: Budgets }) {
  const { currency, rows, past } = data;
  const { error, pending, save, setError } = useSave();
  const [which, setWhich] = useState<Which>("now");
  const { changeOf, change } = useChanges(data.months, setError);
  const month = data.months[MONTHS.indexOf(which)];
  const whole = (n: number) => money(n, currency, true);

  const budgeted = rows.filter((r) => r.usual !== null);
  const usual = sum(budgeted.map((r) => r.usual!));
  const total = sum(budgeted.map((r) => limitOf(r, changeOf(r, which))));
  const spent = sum(budgeted.map((r) => r.spent));
  const missing = rows.filter((r) => r.usual === null && r.costs);
  const different = budgeted.filter((r) => r.costs && r.costs.budget !== r.usual);

  /** Sets usual budgets, and can put them back as they were. */
  function setUsual(budgets: { id: string; usual: number | null }[], said: string) {
    const before = budgets.map(({ id }) => ({ id, usual: rows.find((r) => r.id === id)!.usual }));
    save(
      () => setBudgets(budgets),
      () => sayWithUndo(said, () => setBudgets(before)),
    );
  }
  const toCosts = (some: BudgetRow[]) => some.map((r) => ({ id: r.id, usual: r.costs!.budget }));

  return (
    <Screen>
      <div className="flex items-center justify-between gap-3">
        <Heading level={1}>Budgets</Heading>
        <Button label="Find savings" variant="ghost" className="-mr-3" href="/money/savings" />
      </div>
      {error && <Banner status="error" title={error} />}

      {budgeted.length > 0 && (
        <section aria-label={`Budget for ${monthName(month)}`} className="flex flex-col gap-3">
          <SegmentedControl label="Month" layout="fill" value={which} onChange={(v) => setWhich(v as Which)}>
            {MONTHS.map((m, i) => (
              <SegmentedControlItem key={m} value={m} label={monthName(data.months[i])} />
            ))}
          </SegmentedControl>
          <Card padding={4}>
            <div className="flex flex-col gap-3">
              <div className="flex flex-col">
                <Text type="display-3" hasTabularNumbers>
                  <Roll name={`budget-total-${which}`}>{whole(total)}</Roll>
                </Text>
                <Text color="secondary" hasTabularNumbers>
                  {cents(total - usual) === 0 ? "Your base budget" : `${whole(Math.abs(total - usual))} ${total > usual ? "more" : "less"} than your base of ${whole(usual)}`}
                </Text>
              </div>
              {which === "now" && (
                <div className="flex flex-col gap-1.5">
                  <Meter
                    name="budget-total"
                    label="Of this month's budget used"
                    value={total > 0 ? Math.min(100, (spent / total) * 100) : 100}
                    colour={budgetColour(spent, total)}
                  />
                  <Text type="supporting" color="secondary" hasTabularNumbers>
                    {whole(spent)} spent, {whole(Math.abs(total - spent))} {spent > total ? "over" : "left"}
                  </Text>
                </div>
              )}
              {data.income !== null && (
                <Text type="supporting" color="secondary" hasTabularNumbers>
                  You usually bring in {whole(data.income)} a month.
                </Text>
              )}
            </div>
          </Card>
        </section>
      )}

      {past.length === 0 ? (
        <Card padding={4}>
          <Text color="secondary">
            After a full month of payments, this suggests a budget for each category. To start now,{" "}
            <Link href="/money/transactions/import">import past months from your bank</Link>.
          </Text>
        </Card>
      ) : (
        missing.length > 0 && (
          <Card padding={4}>
            <div className="flex flex-col items-start gap-3">
              <Heading level={2}>Start from what you usually spend</Heading>
              <Text color="secondary">
                Worked out from {past.length === 1 ? monthLabel(past[0]) : `your last ${past.length} full months`}. One unusual month hardly
                counts, and you can change any of them after.
              </Text>
              <Button
                label={missing.length === 1 ? `Set ${missing[0].name} to ${whole(missing[0].costs!.budget)}` : `Set ${missing.length} budgets, ${whole(sum(missing.map((r) => r.costs!.budget)))} a month`}
                variant="primary"
                isLoading={pending}
                onClick={() => setUsual(toCosts(missing), missing.length === 1 ? "Budget set" : `${missing.length} budgets set`)}
              />
              <Unsorted data={data} />
            </div>
          </Card>
        )
      )}

      <section className="flex flex-col gap-3">
        <div className="flex flex-col">
          <Heading level={2}>Spending</Heading>
          {budgeted.length > 0 && <Text color="secondary">+ and − change {monthName(month)} only. Tap a name for its base.</Text>}
        </div>
        <Card padding={0}>
          <ul className="divide-y divide-border">
            {rows.map((r) => (
              <Row
                key={r.id}
                row={r}
                data={data}
                which={which}
                change={changeOf(r, which)}
                onChange={(n) => change(r, which, n)}
                onUsual={(n, said) => setUsual([{ id: r.id, usual: n }], said)}
                pending={pending}
              />
            ))}
          </ul>
        </Card>
        {missing.length === 0 && <Unsorted data={data} />}
        {different.length > 1 && (
          <div>
            <Button
              label="Match every budget to what I usually spend"
              variant="ghost"
              isDisabled={pending}
              onClick={() => setUsual(toCosts(different), `${different.length} budgets changed`)}
            />
          </div>
        )}
      </section>

      <Others data={data} save={save} pending={pending} />
    </Screen>
  );
}

const limitOf = (r: BudgetRow, change: number) => Math.max(0, cents((r.usual ?? 0) + change));

/** Changes for one month, shown at once and saved when the tapping stops. */
function useChanges(months: Budgets["months"], setError: (error: string | null) => void) {
  const [drafts, setDrafts] = useState<Record<string, number>>({});
  const waiting = useRef(new Map<string, { timer: ReturnType<typeof setTimeout>; send: () => void }>());
  useEffect(() => {
    const all = waiting.current;
    // Leaving the page doesn't lose the last tap.
    return () => {
      for (const { timer, send } of all.values()) {
        clearTimeout(timer);
        send();
      }
    };
  }, []);

  const keyOf = (r: BudgetRow, which: Which) => `${r.id}:${which}`;
  return {
    changeOf: (r: BudgetRow, which: Which) => drafts[keyOf(r, which)] ?? r.changes[MONTHS.indexOf(which)],
    change(r: BudgetRow, which: Which, amount: number) {
      const key = keyOf(r, which);
      setError(null);
      setDrafts((was) => ({ ...was, [key]: amount }));
      clearTimeout(waiting.current.get(key)?.timer);
      const send = async () => {
        waiting.current.delete(key);
        const result = await changeBudget(r.id, months[MONTHS.indexOf(which)], amount).catch((err) => ({ ok: false as const, error: explainFailure("Saving", err) }));
        if (result.ok || waiting.current.has(key)) return;
        setError(result.error);
        setDrafts(({ [key]: _, ...rest }) => rest);
      };
      waiting.current.set(key, { send, timer: setTimeout(send, SETTLED_MS) });
    },
  };
}

function Row({
  row: r,
  data,
  which,
  change,
  onChange,
  onUsual,
  pending,
}: {
  row: BudgetRow;
  data: Budgets;
  which: Which;
  change: number;
  onChange: (change: number) => void;
  onUsual: (usual: number | null, said: string) => void;
  pending: boolean;
}) {
  const [open, setOpen] = useState(false);
  const { currency } = data;
  const whole = (n: number) => money(n, currency, true);
  const month = monthName(data.months[MONTHS.indexOf(which)]);
  const limit = limitOf(r, change);
  const over = r.usual !== null && r.spent > limit;
  // Short enough for one line on a phone: what is gone this month, or what to expect next month.
  const note =
    which === "now"
      ? (r.spent > 0 || r.usual !== null) && `${whole(r.spent)} spent${over ? `, ${whole(r.spent - limit)} over` : ""}`
      : r.costs && `Usually ${whole(r.costs.amount)}`;
  const step = (up: boolean) => onChange(cents(nudge(limit, up) - r.usual!));

  return (
    <li>
      <div className="flex items-center gap-3 py-3 pl-4 pr-3">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="group flex min-w-0 flex-1 flex-col text-left">
          <span className="flex items-center gap-1">
            <Text maxLines={1}>{r.name}</Text>
            <ChevronDown aria-hidden className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:text-foreground", open && "rotate-180")} />
          </span>
          {note && (
            <Text type="supporting" color="secondary" hasTabularNumbers>
              {note}
            </Text>
          )}
        </button>
        {r.usual === null ? (
          r.costs ? (
            <Button
              label={`Set ${whole(r.costs.budget)}`}
              aria-label={`Set ${r.name} to ${whole(r.costs.budget)} a month`}
              isDisabled={pending}
              onClick={() => onUsual(r.costs!.budget, "Budget set")}
            />
          ) : (
            <Text type="supporting" color="secondary">No budget</Text>
          )
        ) : (
          <div role="group" aria-label={`${r.name} in ${month}`} className="flex items-center gap-1">
            <IconButton size="icon" variant="outline" className="h-8 w-8" aria-label={`Less for ${r.name}`} disabled={limit <= 0} onClick={() => step(false)}>
              <Minus />
            </IconButton>
            <output className="flex w-20 flex-col items-center">
              <Text hasTabularNumbers>
                <Roll name={`budget-${which}-${r.id}`}>{whole(limit)}</Roll>
              </Text>
              {change !== 0 && (
                <Text type="supporting" color="secondary" hasTabularNumbers>
                  {signed(limit - r.usual, currency, true)}
                </Text>
              )}
            </output>
            <IconButton size="icon" variant="outline" className="h-8 w-8" aria-label={`More for ${r.name}`} onClick={() => step(true)}>
              <Plus />
            </IconButton>
          </div>
        )}
      </div>
      <Collapse open={open}>
        <div className="flex flex-col gap-4 px-4 pb-4 pt-1">
          {r.costs && (
            <Text color="secondary" hasTabularNumbers>
              {r.costs.occasional
                ? `Not every month, but about ${whole(r.costs.amount)} a month on average.`
                : `You usually spend ${whole(r.costs.amount)} a month.`}
            </Text>
          )}
          {r.past.some((n) => n > 0) && <Past row={r} data={data} />}
          <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
            <NumberInput
              label="Base, every month"
              placeholder="No budget"
              units={currency}
              hasClear
              min={0}
              value={r.usual}
              onChange={(n) => n !== r.usual && onUsual(n, n === null ? "Budget removed" : "Budget set")}
            />
            {r.usual !== null && (
              <NumberInput
                label={`${month} only`}
                units={currency}
                min={0}
                value={limit}
                onChange={(n) => n !== null && onChange(cents(n - r.usual!))}
              />
            )}
          </div>
          <div className="-mx-3 -my-1 flex flex-wrap gap-1">
            {r.usual !== null && r.costs && r.costs.budget !== r.usual && (
              <Button label={`Use ${whole(r.costs.budget)} every month`} variant="ghost" isDisabled={pending} onClick={() => onUsual(r.costs!.budget, "Budget set")} />
            )}
            {r.usual !== null && change !== 0 && <Button label={`Back to ${whole(r.usual)} in ${month}`} variant="ghost" onClick={() => onChange(0)} />}
            <DeleteCategory category={r} />
          </div>
        </div>
      </Collapse>
    </li>
  );
}

/** What it cost in each of the past months. */
function Past({ row: r, data }: { row: BudgetRow; data: Budgets }) {
  const most = Math.max(...r.past);
  return (
    <ol aria-label={`${r.name} in past months`} className="flex gap-2">
      {r.past.map((n, i) => (
        <li key={data.past[i]} className="flex min-w-0 max-w-20 flex-1 flex-col items-center gap-1">
          <span aria-hidden className="flex h-14 w-full items-end">
            <span className="min-h-0.5 w-full rounded-t-sm bg-brand/60" style={{ height: `${(n / most) * 100}%` }} />
          </span>
          <Text type="supporting" hasTabularNumbers>{money(n, data.currency, true)}</Text>
          <Text type="supporting" color="secondary">{monthLabel(data.past[i]).split(" ")[0]}</Text>
        </li>
      ))}
    </ol>
  );
}

/** Suggestions are only as good as the sorting behind them. */
function Unsorted({ data }: { data: Budgets }) {
  if (!data.past.length || data.unsorted < 1) return null;
  return (
    <Text type="supporting" color="secondary" hasTabularNumbers>
      {money(data.unsorted, data.currency, true)} in those months has no category yet, so some of these may be low.{" "}
      <Link href="/money/transactions?category=none">Sort it</Link>
    </Text>
  );
}

function useDelete() {
  const confirm = useConfirm();
  const { save, pending } = useSave();
  const remove = async (c: { id: string; name: string }) => {
    const sure = await confirm({
      title: `Delete ${c.name}?`,
      body: "Its payments stay, without a category. Rules that use it are deleted.",
      confirmLabel: "Delete",
      destructive: true,
    });
    if (sure) save(() => deleteCategory(c.id));
  };
  return { remove, pending };
}

function DeleteCategory({ category }: { category: { id: string; name: string } }) {
  const { remove, pending } = useDelete();
  return <Button label="Delete category" variant="ghost" isDisabled={pending} onClick={() => void remove(category)} />;
}

/** The categories that aren't spending, a new one, and the currency it all adds up in. */
function Others({ data, save, pending }: { data: Budgets; save: ReturnType<typeof useSave>["save"]; pending: boolean }) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState("expense");
  const { remove } = useDelete();
  return (
    <>
      {KINDS.map((k) => {
        const mine = data.others.filter((c) => c.kind === k.value);
        if (!mine.length) return null;
        const about = ABOUT[k.value as Category["kind"]];
        return (
          <section key={k.value} className="flex flex-col gap-3">
            <div className="flex flex-col">
              <Heading level={2}>{k.label}</Heading>
              {about && <Text color="secondary">{about}</Text>}
            </div>
            <Card padding={0}>
              <ul className="divide-y divide-border">
                {mine.map((c) => (
                  <li key={c.id} className="flex items-center gap-2 py-2 pl-4 pr-2">
                    <span className="min-w-0 flex-1">
                      <Text maxLines={1}>{c.name}</Text>
                    </span>
                    <MoreMenu
                      label={`More for ${c.name}`}
                      alignment="end"
                      isDisabled={pending}
                      items={[{ label: "Delete category", variant: "destructive", onClick: () => void remove(c) }]}
                    />
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        );
      })}
      <Card padding={4}>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            save(
              () => addCategory({ name, kind: kind as Category["kind"] }),
              () => setName(""),
            );
          }}
        >
          <Heading level={2}>New category</Heading>
          <div className="grid grid-cols-2 gap-3">
            <TextInput label="Name" value={name} onChange={setName} />
            <Selector label="Type" options={KINDS} value={kind} onChange={setKind} />
          </div>
          <Button type="submit" label="Add category" isLoading={pending} />
        </form>
      </Card>
      <Selector
        label="Show totals in"
        description="Other currencies are converted at the day's European Central Bank rate."
        hasSearch
        options={CURRENCIES}
        value={data.currency}
        onChange={(c) => save(() => saveCurrency(c))}
      />
    </>
  );
}
