"use client";

import { useRouter } from "next/navigation";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Collapsible } from "@astryxdesign/core/Collapsible";
import { Heading } from "@astryxdesign/core/Heading";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { Screen } from "@/components/screen";
import { useConfirm } from "@/components/ui/app-dialogs";
import { useSave } from "@/components/use-save";
import { fullDay } from "@/lib/days";
import { acceptFiled, refile, unfile } from "@/modules/money/actions";
import { categoryOptions } from "@/modules/money/components/category-options";
import { signed } from "@/modules/money/format";
import type { FiledCategory, Place } from "@/modules/money/lib/review";
import type { Category } from "@/modules/money/store";

/** What the app filed by itself, to check, change or take back. */
export function FiledScreen({ filed, categories }: { filed: FiledCategory[]; categories: Category[] }) {
  const router = useRouter();
  const confirm = useConfirm();
  const { error, pending, save } = useSave();
  const total = filed.reduce((n, c) => n + c.count, 0);

  async function putBack() {
    const sure = await confirm({
      title: total === 1 ? "Put it back to review?" : `Put all ${total} back to review?`,
      body: "They lose the category the app gave them. Anything you filed yourself stays.",
      confirmLabel: "Put back",
    });
    if (sure) save(() => unfile(), () => router.push("/money/transactions?review=1"));
  }

  return (
    <Screen>
      <div className="flex flex-col gap-1">
        <Heading level={1}>Filed for you</Heading>
        <Text color="secondary">
          {total === 0
            ? "Nothing to check. What the app files by itself shows up here."
            : "Filed by the name of the place. Open a category to check it, and change what's wrong: the same place then follows your choice."}
        </Text>
      </div>
      {error && <Banner status="error" title={error} />}
      {filed.map((c) => (
        <Card key={c.id} padding={4}>
          <section aria-label={c.name}>
            <Collapsible
              defaultIsOpen={false}
              trigger={
                <span className="flex min-w-0 flex-col items-start text-left">
                  <Heading level={2}>{c.name}</Heading>
                  <Text type="supporting" color="secondary">
                    {c.count === 1 ? "1 transaction" : `${c.count} transactions`}
                  </Text>
                </span>
              }
            >
              <ul className="mt-3 divide-y divide-border border-t border-border">
                {c.places.map((p) => (
                  <FiledPlace key={p.ids[0]} place={p} category={c.id} categories={categories} />
                ))}
              </ul>
            </Collapsible>
          </section>
        </Card>
      ))}
      {total > 0 && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            label="All correct"
            variant="primary"
            isLoading={pending}
            onClick={() => save(() => acceptFiled(), () => router.push("/money/transactions"))}
          />
          <Button label="Put them all back" variant="ghost" isDisabled={pending} onClick={() => void putBack()} />
        </div>
      )}
    </Screen>
  );
}

function FiledPlace({ place: p, category, categories }: { place: Place; category: string; categories: Category[] }) {
  const { error, pending, save } = useSave();
  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
        <span className="flex min-w-0 flex-col">
          <Text>{p.merchant}</Text>
          <Text type="supporting" color="secondary">
            {p.ids.length > 1 ? `${p.ids.length} times, last on ${fullDay(p.to)}` : fullDay(p.to)}
          </Text>
        </span>
        <span className="shrink-0">
          <Text hasTabularNumbers>{signed(p.total, p.currency)}</Text>
        </span>
      </div>
      <div className="sm:w-52">
        <Selector
          label={`Category for ${p.merchant}`}
          isLabelHidden
          hasSearch
          options={categoryOptions(categories)}
          value={category}
          isDisabled={pending}
          onChange={(id) => id && id !== category && save(() => refile(p.ids, id))}
        />
      </div>
      {error && <Banner status="error" title={error} />}
    </li>
  );
}
