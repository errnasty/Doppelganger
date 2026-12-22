"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Screen } from "@/components/screen";
import { deleteRule, saveRule } from "@/modules/money/actions";
import { categoryOptions } from "@/modules/money/components/category-options";
import { useSave } from "@/modules/money/components/use-save";
import type { Category, RuleRow } from "@/modules/money/store";

const EMPTY = { contains: "", merchant: "", categoryId: "" };

export function RulesScreen({ rules, categories }: { rules: RuleRow[]; categories: Category[] }) {
  const { error, pending, save } = useSave();
  const [form, setForm] = useState(EMPTY);
  const names = new Map(categories.map((c) => [c.id, c.name]));
  return (
    <Screen>
      <div className="flex flex-col gap-1">
        <Heading level={1}>Rules</Heading>
        <Text color="secondary">
          Name and file bank alerts as they arrive. The longest match wins.
        </Text>
      </div>
      {error && <Banner status="error" title={error} />}
      {rules.length > 0 && (
        <Card padding={0}>
          <ul className="divide-y divide-border">
            {rules.map((r) => (
              <li key={r.id} className="flex items-center gap-2 py-1 pl-4 pr-2">
                <button
                  type="button"
                  className="flex min-h-12 min-w-0 flex-1 flex-col justify-center text-left"
                  onClick={() =>
                    setForm({ contains: r.contains, merchant: r.merchant ?? "", categoryId: r.categoryId ?? "" })
                  }
                >
                  <Text maxLines={1}>“{r.contains}”</Text>
                  <Text type="supporting" color="secondary" maxLines={1}>
                    {[r.merchant, r.categoryId && names.get(r.categoryId)].filter(Boolean).join(" · ")}
                  </Text>
                </button>
                <IconButton
                  label={`Delete the rule for ${r.contains}`}
                  variant="ghost"
                  icon={<X className="h-4 w-4" />}
                  isDisabled={pending}
                  onClick={() => save(() => deleteRule(r.id))}
                />
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card padding={4}>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            save(
              () => saveRule({ ...form, categoryId: form.categoryId || null }),
              () => setForm(EMPTY),
            );
          }}
        >
          <Heading level={2}>{rules.some((r) => r.contains === form.contains) ? "Change this rule" : "New rule"}</Heading>
          <TextInput
            label="When the bank's text contains"
            placeholder="grab"
            value={form.contains}
            onChange={(contains) => setForm((f) => ({ ...f, contains }))}
          />
          <TextInput
            label="Call it"
            isOptional
            value={form.merchant}
            onChange={(merchant) => setForm((f) => ({ ...f, merchant }))}
          />
          <Selector
            label="File it under"
            hasSearch
            placeholder="Pick a category"
            options={categoryOptions(categories)}
            value={form.categoryId}
            onChange={(categoryId) => setForm((f) => ({ ...f, categoryId }))}
          />
          <Button type="submit" label="Save rule" variant="primary" isLoading={pending} />
        </form>
      </Card>
    </Screen>
  );
}
