"use client";

import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { FileInput } from "@astryxdesign/core/FileInput";
import { Link } from "@astryxdesign/core/Link";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { fullDay } from "@/lib/days";
import { explainFailure } from "@/lib/problems/browser";
import { importStatement } from "@/modules/money/actions";
import { money } from "@/modules/money/format";
import type { Imported } from "@/modules/money/lib/bank-file/import";
import { readStatement, StatementError, type Statement } from "@/modules/money/lib/bank-file/read";
import type { Account } from "@/modules/money/store";

type Picked = { file: string; csv: string; statement: Statement; accountId: string | null };
type Failure = { file: string; why: string };
type Total = Pick<Imported, "added" | "here" | "toReview" | "filed" | "moves"> & { endings: string[]; failed: Failure[] };
type State =
  | { step: "choose"; failed: Failure[] }
  | { step: "looking" }
  | { step: "ready"; picked: Picked[]; failed: Failure[] }
  | { step: "adding"; at: number; of: number }
  | { step: "done"; total: Total };

const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-SG")} ${n === 1 ? one : many}`;
const fits = (s: Statement) => (a: Account) => !s.currency || a.currency === s.currency;

/** The account a file is about, when that is certain. */
function accountFor(s: Statement, accounts: Account[]): string | null {
  const known = accounts.filter((a) => fits(s)(a) && a.last4.some((e) => s.endings.includes(e)));
  if (known.length === 1) return known[0].id;
  const could = accounts.filter(fits(s));
  return could.length === 1 && could[0].last4.length === 0 ? could[0].id : null;
}

/** Reads bank files here in the browser, shows what's in them, and adds them. */
export function StatementImporter({ accounts }: { accounts: Account[] }) {
  const [state, setState] = useState<State>({ step: "choose", failed: [] });

  async function look(chosen: File | File[] | null) {
    const files = chosen ? [chosen].flat() : [];
    if (!files.length) return;
    setState({ step: "looking" });
    const picked: Picked[] = [];
    const failed: Failure[] = [];
    for (const file of files) {
      try {
        const csv = await file.text();
        const statement = readStatement(csv);
        picked.push({ file: file.name, csv, statement, accountId: accountFor(statement, accounts) });
      } catch (err) {
        failed.push({ file: file.name, why: err instanceof StatementError ? err.message : explainFailure("Opening the file", err) });
      }
    }
    setState(picked.length ? { step: "ready", picked, failed } : { step: "choose", failed });
  }

  async function add(picked: Picked[]) {
    const total: Total = { added: 0, here: 0, toReview: 0, filed: 0, moves: 0, endings: [], failed: [] };
    for (const [at, { file, csv, accountId }] of picked.entries()) {
      setState({ step: "adding", at: at + 1, of: picked.length });
      const result = await importStatement(accountId!, csv).catch((err) => ({
        ok: false as const,
        error: explainFailure("Adding the payments", err),
      }));
      if (!result.ok) total.failed.push({ file, why: result.error });
      else {
        total.added += result.data.added;
        total.here += result.data.here;
        total.toReview += result.data.toReview;
        total.filed += result.data.filed;
        total.moves += result.data.moves;
        total.endings.push(...result.data.endings);
      }
    }
    setState({ step: "done", total });
  }

  if (state.step === "choose" || state.step === "looking") {
    return (
      <div className="flex flex-col gap-3">
        <FileInput
          label="Bank files"
          description="Its name ends in .csv. Choose several at once if you like. DBS, POSB and OCBC work, and so do most banks that list money in and out separately."
          mode="dropzone"
          accept=".csv,text/csv"
          isMultiple
          value={[]}
          onChange={(files) => void look(files)}
          isLoading={state.step === "looking"}
        />
        {state.step === "choose" && <Failures failed={state.failed} />}
        <Text type="supporting" color="secondary">
          The file itself isn&apos;t kept, and card numbers are left out. What&apos;s already in Money is skipped.
        </Text>
      </div>
    );
  }

  if (state.step === "ready") {
    const { picked, failed } = state;
    const total = picked.reduce((n, p) => n + p.statement.rows.length, 0);
    const choose = (i: number, accountId: string | null) =>
      setState({ ...state, picked: picked.map((p, j) => (j === i ? { ...p, accountId } : p)) });
    return (
      <div className="flex flex-col gap-4">
        <Failures failed={failed} />
        {picked.map((p, i) => (
          <Preview key={`${i}-${p.file}`} picked={p} accounts={accounts} onAccount={(id) => choose(i, id)} />
        ))}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            label={`Add ${count(total, "payment")}`}
            variant="primary"
            isDisabled={picked.some((p) => !p.accountId)}
            onClick={() => void add(picked)}
          />
          <Button label="Choose something else" variant="ghost" onClick={() => setState({ step: "choose", failed: [] })} />
        </div>
        {picked.some((p) => !p.accountId) && (
          <Text type="supporting" color="secondary">
            Pick the account each file belongs to first.
          </Text>
        )}
      </div>
    );
  }

  if (state.step === "adding") {
    return (
      <Card padding={4}>
        <div role="status">
          <Text>{state.of > 1 ? `Adding file ${state.at} of ${state.of}…` : "Adding your transactions…"}</Text>
        </div>
      </Card>
    );
  }

  const { added, here, toReview, filed, moves, endings, failed } = state.total;
  return (
    <Card padding={4}>
      <div className="flex flex-col gap-4">
        <div role="status" className="flex flex-col gap-1">
          <Text weight="semibold">{added ? `Added ${count(added, "payment")}` : "Nothing new to add"}</Text>
          {here > 0 && (
            <Text color="secondary">{count(here, "was", "were")} already in Money, so {here === 1 ? "it was" : "they were"} skipped.</Text>
          )}
          {filed > 0 && (
            <Text color="secondary">
              {count(filed, "was", "were")} filed by the name of the place. <Link href="/money/transactions/filed">Check {filed === 1 ? "it" : "them"}</Link>
            </Text>
          )}
          {moves > 0 && <Text color="secondary">{count(moves, "transfer", "transfers")} between your accounts found.</Text>}
          {toReview > 0 && (
            <Text color="secondary">
              {count(toReview, "needs", "need")} a category. You answer once for each place, and it files the rest.
            </Text>
          )}
          {endings.length > 0 && (
            <Text color="secondary">Bank alerts for {list(endings.map((e) => `·${e}`))} now find this account too.</Text>
          )}
        </div>
        <Failures failed={failed} />
        <div className="flex flex-col gap-2 sm:flex-row">
          {toReview > 0 && <Button label="Pick categories" variant="primary" href="/money/transactions?review=1" />}
          <Button label="See transactions" variant={toReview > 0 ? "secondary" : "primary"} href="/money/transactions" />
          <Button label="Import more" variant="ghost" onClick={() => setState({ step: "choose", failed: [] })} />
        </div>
      </div>
    </Card>
  );
}

const list = (words: string[]) => (words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : words[0]);

function Preview({ picked, accounts, onAccount }: { picked: Picked; accounts: Account[]; onAccount: (id: string | null) => void }) {
  const { statement: s, file, accountId } = picked;
  const could = accounts.filter(fits(s));
  const currency = s.currency ?? accounts.find((a) => a.id === accountId)?.currency ?? could[0]?.currency ?? "SGD";
  const days = s.rows.map((r) => r.day).sort();
  const sum = (sign: 1 | -1) => s.rows.reduce((n, r) => (Math.sign(r.amount) === sign ? n + Math.abs(r.amount) : n), 0);
  const left = [
    s.pending > 0 && `${count(s.pending, "is", "are")} still pending at the bank`,
    s.unread > 0 && `${count(s.unread, "line has", "lines have")} no date or amount`,
  ].filter(Boolean);
  return (
    <Card padding={4}>
      <section aria-label={file} className="flex flex-col gap-3">
        <div className="flex min-w-0 flex-col">
          <Text weight="semibold">{s.name ?? file}</Text>
          <Text color="secondary">
            {count(s.rows.length, "payment")}, {fullDay(days[0])} to {fullDay(days.at(-1)!)}
          </Text>
          <Text color="secondary" hasTabularNumbers>
            {money(sum(1), currency)} in, {money(sum(-1), currency)} out
          </Text>
        </div>
        {left.length > 0 && <Text type="supporting" color="secondary">Left out: {left.join(", and ")}.</Text>}
        {could.length > 0 ? (
          <Selector
            label="Goes into"
            placeholder="Pick an account"
            options={could.map((a) => ({ value: a.id, label: a.name }))}
            value={accountId ?? ""}
            onChange={(v) => onAccount(v || null)}
          />
        ) : (
          <Banner
            status="warning"
            title={`None of your accounts are in ${s.currency}`}
            endContent={<Button label="Add an account" href="/money/accounts/new" />}
          />
        )}
      </section>
    </Card>
  );
}

function Failures({ failed }: { failed: Failure[] }) {
  return failed.map((f) => <Banner key={f.file} status="error" title={f.file} description={f.why} />);
}
