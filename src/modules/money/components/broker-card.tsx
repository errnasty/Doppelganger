"use client";

import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { DateInput, type DateInputProps } from "@astryxdesign/core/DateInput";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { addDays, dayLabel, daysBetween, fullDay } from "@/lib/days";
import { useConfirm } from "@/components/ui/app-dialogs";
import { connectBroker, disconnectBroker, syncBrokerNow } from "@/modules/money/actions";
import { useSave } from "@/components/use-save";
import type { Broker } from "@/modules/money/store";

type IsoDate = NonNullable<DateInputProps["value"]>;

/** The query sections our reader needs, as IBKR names them. */
const SECTIONS = ["Account Information", "Net Asset Value (NAV) in Base", "Open Positions (Summary)", "Trades (Execution)", "Cash Transactions (Detail)"];

export function BrokerCard({ broker, today }: { broker: Broker | null; today: string }) {
  const confirm = useConfirm();
  const { error, pending, save } = useSave();
  const [editing, setEditing] = useState(false);
  const [token, setToken] = useState("");
  const [queryId, setQueryId] = useState(broker?.queryId ?? "");
  const [expiresOn, setExpiresOn] = useState(addDays(today, 365));

  if (broker && !editing) {
    const left = daysBetween(today, broker.expiresOn);
    return (
      <div className="flex flex-col gap-3">
        {left <= 14 && (
          <Banner
            status={left < 0 ? "error" : "warning"}
            title={left < 0 ? "Your IBKR token has expired" : `Your IBKR token expires on ${dayLabel(broker.expiresOn)}`}
            description="Make a new one in Client Portal, then replace it here."
            endContent={<Button label="Replace" onClick={() => setEditing(true)} />}
          />
        )}
        {(error ?? broker.lastError) && <Banner status="error" title={error ?? broker.lastError} />}
        <div className="flex flex-wrap items-center gap-2">
          <Text color="secondary">
            {broker.lastSyncAt
              ? `Updated ${broker.lastSyncAt.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`
              : "Not updated yet"}
          </Text>
          <Button label="Update now" size="sm" isLoading={pending} onClick={() => save(syncBrokerNow)} />
          <Button label="Replace token" size="sm" variant="ghost" onClick={() => setEditing(true)} />
          <Button
            label="Disconnect"
            size="sm"
            variant="ghost"
            onClick={async () => {
              const sure = await confirm({
                title: "Disconnect IBKR?",
                body: "The saved token is deleted and updates stop. Your holdings stay as they are.",
                confirmLabel: "Disconnect",
              });
              if (sure) save(disconnectBroker);
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <Card padding={4}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          save(
            () => connectBroker({ token, queryId, expiresOn }),
            () => {
              setToken("");
              setEditing(false);
            },
          );
        }}
      >
        <div className="flex flex-col gap-1">
          <Heading level={2}>{broker ? "Replace your IBKR token" : "Connect IBKR"}</Heading>
          <Text color="secondary">Read-only: this can see your reports and can never trade.</Text>
        </div>
        {!broker && (
          <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm">
            <li>
              In IBKR Client Portal, open Performance &amp; Reports → Flex Queries and create an Activity Flex Query,
              with every field ticked in: {SECTIONS.join(", ")}.
            </li>
            <li>Set the format to XML and the period to Last 365 Calendar Days, then save it. Its number is the query ID.</li>
            <li>On the same page, turn on Flex Web Service and generate a token that lasts a year.</li>
          </ol>
        )}
        {error && <Banner status="error" title={error} />}
        <TextInput label="Token" type="password" autoComplete="off" value={token} onChange={setToken} />
        <div className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
          <TextInput label="Query ID" value={queryId} onChange={setQueryId} />
          <DateInput
            label="Token expires"
            format={fullDay}
            value={expiresOn as IsoDate}
            min={today as IsoDate}
            onChange={(d) => d && setExpiresOn(d)}
          />
        </div>
        <Text type="supporting" color="secondary">
          The token is stored encrypted. Fetching the first report can take a minute.
        </Text>
        <div className="flex gap-2">
          <Button type="submit" label="Connect" variant="primary" isLoading={pending} />
          {editing && <Button label="Cancel" variant="ghost" onClick={() => setEditing(false)} />}
        </div>
      </form>
    </Card>
  );
}
