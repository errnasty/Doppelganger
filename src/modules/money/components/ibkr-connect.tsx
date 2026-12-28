"use client";

import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { DateInput, type DateInputProps } from "@astryxdesign/core/DateInput";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Do, Guide, type GuideStep } from "@/components/guide";
import { Screen } from "@/components/screen";
import { Connecting } from "@/components/symbols/connecting";
import { useDraft } from "@/components/use-draft";
import { useSave } from "@/components/use-save";
import { addDays, fullDay } from "@/lib/days";
import { dropDraft } from "@/lib/ui/drafts";
import { connectBroker } from "@/modules/money/actions";

type IsoDate = NonNullable<DateInputProps["value"]>;

/** The parts of the report our reader needs, as IBKR names them. */
const SECTIONS = ["Account Information", "Net Asset Value (NAV) in Base", "Open Positions", "Trades", "Cash Transactions"];
const IBKR = "https://www.interactivebrokers.com/sso/Login";

/** Setting up IBKR's report and its token. Someone who has the report only makes a new token. */
export function IbkrConnect({ queryId: held, today }: { queryId: string | null; today: string }) {
  const guide = held ? "ibkr-token" : "ibkr";
  const { error, pending, saved, save } = useSave();
  const [token, setToken] = useState("");
  const [queryId, setQueryId] = useState(held ?? "");
  const [expiresOn, setExpiresOn] = useState(addDays(today, 365));
  // The token is a secret and is never kept here.
  useDraft("ibkr-query", queryId && queryId !== held ? queryId : null, setQueryId);

  const open = (
    <div>
      <Button label="Open IBKR" variant="primary" href={IBKR} target="_blank" rel="noopener noreferrer" />
    </div>
  );
  const query = <TextInput label="Query ID" description="Numbers only, about 6 or 7 of them." value={queryId} onChange={setQueryId} inputMode="numeric" />;
  const report: GuideStep[] = [
    {
      title: "Find the reports page at IBKR",
      body: (
        <>
          <Do>
            {[
              "Sign in on IBKR’s website, the way you always do.",
              <>
                In the menu, choose <b>Performance &amp; Reports</b>, then <b>Flex Queries</b>.
              </>,
            ]}
          </Do>
          {open}
        </>
      ),
    },
    {
      title: "Start a new report",
      body: (
        <Do>
          {[
            <>
              Next to <b>Activity Flex Query</b>, click the <b>+</b>.
            </>,
            <>
              For the name, type <b>Doppelganger</b>.
            </>,
          ]}
        </Do>
      ),
    },
    {
      title: "Choose what goes in it",
      body: (
        <>
          <Text>
            Click each of these five names in the list. In the box that opens, tick <b>Select All</b>, then click <b>Save</b>.
          </Text>
          <Do>{SECTIONS.map((s) => <b key={s}>{s}</b>)}</Do>
          <Text color="secondary">Leave everything else in the list alone.</Text>
        </>
      ),
    },
    {
      title: "Set two options and save",
      body: (
        <Do>
          {[
            <>
              Further down, set <b>Format</b> to <b>XML</b>.
            </>,
            <>
              Set <b>Period</b> to <b>Last 365 Calendar Days</b>.
            </>,
            <>
              Click <b>Continue</b>, then <b>Create</b>.
            </>,
          ]}
        </Do>
      ),
    },
    {
      title: "Copy the report’s number",
      body: (
        <>
          <Text>
            Your new report is now in the list. Click the small <b>i</b> beside it. Copy the <b>Query ID</b> at the top and paste it here:
          </Text>
          {query}
        </>
      ),
    },
  ];
  const steps: GuideStep[] = [
    ...(held ? [] : report),
    {
      title: "Let this app fetch the report",
      body: (
        <>
          <Do>
            {[
              <>
                {held ? "At IBKR, open Performance & Reports, then Flex Queries. Find" : "On the same page, find"} <b>Flex Web Service</b> and click the
                small gear beside it.
              </>,
              <>
                Tick the box to turn it on. For how long it lasts, choose <b>1 year</b>.
              </>,
              <>
                Click <b>Generate New Token</b>. A token is a long number that works like a key.
              </>,
            ]}
          </Do>
          {held && open}
        </>
      ),
    },
    {
      title: "Paste the token and connect",
      body: (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            save(
              () => connectBroker({ token, queryId, expiresOn }),
              () => {
                dropDraft(`guide.${guide}`);
                dropDraft("ibkr-query");
                return "/money/investments";
              },
              { tick: true },
            );
          }}
        >
          <TextInput label="Token" type="password" autoComplete="off" value={token} onChange={setToken} />
          {(held || !queryId.trim()) && query}
          <DateInput
            label="Token stops working on"
            description="If you chose 1 year, leave this as it is."
            format={fullDay}
            value={expiresOn as IsoDate}
            min={today as IsoDate}
            onChange={(d) => d && setExpiresOn(d)}
          />
          {error && <Banner status="error" title={error} />}
          <Button type="submit" label="Connect" variant="primary" isLoading={pending} isDisabled={!token.trim() || !queryId.trim()} />
          {(pending || saved) && <Connecting service="IBKR" done={saved} />}
          <Text type="supporting" color="secondary">
            {pending ? "Asking IBKR for your report. This can take a minute, so keep this page open." : "The token is stored locked. It can read your reports and can never trade."}
          </Text>
        </form>
      ),
    },
  ];
  return (
    <Screen>
      <div className="flex flex-col gap-1">
        <Heading level={1}>{held ? "Renew IBKR" : "Connect IBKR"}</Heading>
        <Text color="secondary">
          {held
            ? "IBKR’s key lasts a year at most. Make a new one and everything carries on."
            : "You set up a report once, and this app reads it every day. It takes about 10 minutes, and it can never trade."}
        </Text>
      </div>
      <Guide
        id={guide}
        label="Connecting IBKR"
        on="computer"
        need="your IBKR username and password, and the phone you approve sign-ins with."
        steps={steps}
        stuck={[
          { problem: "I can’t find Performance & Reports", answer: "Use IBKR’s website, not its phone app. If the menu is hidden, click the three lines in the corner." },
          { problem: "I can’t find Flex Web Service", answer: "It can also be under Settings, then Account Settings." },
          { problem: "I lost the token", answer: "Just make another one. Only the newest works." },
          { problem: "It says the report isn’t ready", answer: "IBKR can need a few minutes for a new report. Wait a little, then press Connect again." },
        ]}
      />
    </Screen>
  );
}
