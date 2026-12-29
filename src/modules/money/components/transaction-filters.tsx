"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "@astryxdesign/core/Button";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { fullDay } from "@/lib/days";
import { categoryOptions } from "@/modules/money/components/category-options";
import { monthLabel } from "@/modules/money/format";
import type { Account, Category, TransactionFilter } from "@/modules/money/store";

/** Long enough not to look again at every letter. */
const TYPING_MS = 300;

/** Filters live in the address, so Back and a shared link both work. */
export function TransactionFilters({
  filter,
  accounts,
  categories,
  months,
}: {
  filter: TransactionFilter;
  accounts: Account[];
  categories: Category[];
  months: string[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [search, setSearch] = useState(filter.search ?? "");
  const typing = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(typing.current), []);
  const current = {
    // What is in the box now, even when it is still being typed.
    q: search.trim(),
    account: filter.accountId ?? "",
    category: filter.categoryId ?? "",
    month: filter.month ?? "",
    from: filter.from ?? "",
    to: filter.to ?? "",
  };
  const go = (change: Partial<typeof current>) => {
    clearTimeout(typing.current);
    const q = new URLSearchParams(Object.entries({ ...current, ...change }).filter(([, v]) => v));
    router.replace(`${pathname}?${q}`, { scroll: false });
  };
  const active = Object.values(current).some(Boolean);
  return (
    <div className="flex flex-col gap-3">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          go({ q: search.trim() });
        }}
      >
        <TextInput label="Search payments" isLabelHidden placeholder="Search a place, note or amount" type="search"
          value={search}
          onChange={(typed) => {
            setSearch(typed);
            clearTimeout(typing.current);
            typing.current = setTimeout(() => go({ q: typed.trim() }), TYPING_MS);
          }}
        />
      </form>
      <div className="grid grid-cols-[auto_auto_auto] gap-2 [&>*]:min-w-0">
        <Selector
          label="Month"
          isLabelHidden
          options={[{ value: "", label: "Month" }, ...months.map((m) => ({ value: m, label: monthLabel(m) }))]}
          value={current.month}
          onChange={(month) => go({ month, from: "", to: "" })}
        />
        <Selector
          label="Category"
          isLabelHidden
          hasSearch
          options={[
            { value: "", label: "Category" },
            { value: "none", label: "No category" },
            ...categoryOptions(categories),
          ]}
          value={current.category}
          onChange={(category) => go({ category })}
        />
        <Selector
          label="Account"
          isLabelHidden
          options={[{ value: "", label: "Account" }, ...accounts.map((a) => ({ value: a.id, label: a.name }))]}
          value={current.account}
          onChange={(account) => go({ account })}
        />
      </div>
      {active && (
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          {filter.from && filter.to && (
            <Text color="secondary">
              {fullDay(filter.from)} to {fullDay(filter.to)}
            </Text>
          )}
          <Button
            label="Clear filters"
            variant="ghost"
            size="sm"
            onClick={() => {
              clearTimeout(typing.current);
              setSearch("");
              router.replace(pathname);
            }}
          />
        </div>
      )}
    </div>
  );
}
