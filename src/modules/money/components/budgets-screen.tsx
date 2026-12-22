"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { IconButton } from "@astryxdesign/core/IconButton";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { useConfirm } from "@/components/ui/app-dialogs";
import { Screen } from "@/components/screen";
import { deleteCategory, saveCategory, saveCurrency } from "@/modules/money/actions";
import { useSave } from "@/components/use-save";
import { CURRENCIES } from "@/modules/money/format";
import type { Category } from "@/modules/money/store";

const KINDS = [
  { value: "expense", label: "Spending" },
  { value: "giving", label: "Giving" },
  { value: "income", label: "Income" },
  { value: "transfer", label: "Between accounts" },
];

/** Categories and their monthly limits. A limit saves when you leave its field. */
export function BudgetsScreen({ categories, currency }: { categories: Category[]; currency: string }) {
  const confirm = useConfirm();
  const { error, pending, save } = useSave();
  const [name, setName] = useState("");
  const [kind, setKind] = useState("expense");

  async function remove(c: Category) {
    const sure = await confirm({
      title: `Delete ${c.name}?`,
      body: "Its transactions stay, without a category. Rules that use it are deleted.",
      confirmLabel: "Delete",
      destructive: true,
    });
    if (sure) save(() => deleteCategory(c.id));
  }

  return (
    <Screen>
      <Heading level={1}>Budgets</Heading>
      {error && <Banner status="error" title={error} />}
      {KINDS.map((k) => {
        const mine = categories.filter((c) => c.kind === k.value);
        if (!mine.length) return null;
        return (
          <section key={k.value} className="flex flex-col gap-3">
            <div className="flex flex-col">
              <Heading level={2}>{k.label}</Heading>
              {k.value === "expense" && <Text color="secondary">Set a monthly limit where you want one.</Text>}
              {k.value === "giving" && <Text color="secondary">Not counted as spending. It has its own total.</Text>}
              {k.value === "transfer" && <Text color="secondary">Not counted as income or spending.</Text>}
            </div>
            <Card padding={0}>
              <ul className="divide-y divide-border">
                {mine.map((c) => (
                  <li key={c.id} className="flex items-center gap-2 py-2 pl-4 pr-2">
                    <span className="min-w-0 flex-1">
                      <Text maxLines={1}>{c.name}</Text>
                    </span>
                    {k.value === "expense" && (
                      <div className="w-36">
                        <NumberInput
                          label={`Monthly limit for ${c.name}`}
                          isLabelHidden
                          placeholder="No limit"
                          units={currency}
                          hasClear
                          min={1}
                          value={c.monthlyLimit}
                          onChange={(monthlyLimit) => save(() => saveCategory(c.id, { name: c.name, kind: c.kind, monthlyLimit }))}
                        />
                      </div>
                    )}
                    <IconButton
                      label={`Delete ${c.name}`}
                      variant="ghost"
                      icon={<X className="h-4 w-4" />}
                      isDisabled={pending}
                      onClick={() => void remove(c)}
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
              () => saveCategory(null, { name, kind: kind as Category["kind"], monthlyLimit: null }),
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
        value={currency}
        onChange={(c) => save(() => saveCurrency(c))}
      />
    </Screen>
  );
}
