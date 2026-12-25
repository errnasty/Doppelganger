import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Collapsible } from "@astryxdesign/core/Collapsible";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Do, Guide, type GuideStep } from "@/components/guide";
import { Screen } from "@/components/screen";
import { fullDay } from "@/lib/days";
import { StatementImporter } from "@/modules/money/components/statement-importer";
import { UndoImport } from "@/modules/money/components/undo-import";
import type { PastImport } from "@/modules/money/lib/bank-file/import";
import type { Account } from "@/modules/money/store";

const STEPS: GuideStep[] = [
  {
    title: "Find your past payments",
    body: (
      <Do>
        {[
          "Sign in on your bank’s website. Its phone app usually can’t do this.",
          <>
            Open the account and look for <b>Transaction History</b>.
          </>,
          "Choose the earliest start date it allows. DBS and OCBC go back about 6 months.",
        ]}
      </Do>
    ),
  },
  {
    title: "Download them",
    body: (
      <Do>
        {[
          <>
            Look for <b>Download</b> or <b>Export</b>, often near the top or the bottom of the list.
          </>,
          <>
            If it asks what kind, choose <b>CSV</b>. A PDF statement won&apos;t work.
          </>,
          "The file goes to your Downloads folder.",
        ]}
      </Do>
    ),
  },
  {
    title: "Add it below",
    body: <Text>Choose the file in the box below. You see what&apos;s in it before anything is added, and you can take it back afterwards.</Text>,
  },
];
const STUCK = [
  { problem: "I only see a PDF", answer: "That’s the monthly statement. Look for the list of payments instead, where you can choose dates." },
  { problem: "Will it add payments twice?", answer: "No. Payments already in Money are skipped, so you can add overlapping months." },
];

export function ImportScreen({ accounts, imports }: { accounts: Account[]; imports: PastImport[] }) {
  return (
    <Screen>
      <div className="flex flex-col gap-1">
        <Heading level={1}>Import payments</Heading>
        <Text color="secondary">
          Your bank can give you a file of past payments. Add it here and those months fill in.
        </Text>
      </div>
      {accounts.length === 0 ? (
        <Banner
          status="info"
          title="Add the account first"
          description="Then its past payments have somewhere to go."
          endContent={<Button label="Add an account" href="/money/accounts/new" />}
        />
      ) : (
        <>
          <Collapsible trigger={<Heading level={2}>How to get the file</Heading>} defaultIsOpen={imports.length === 0}>
            <div className="pt-3">
              <Guide id="bank-file" label="Getting a file from your bank" on="computer" need="your sign-in for your bank’s website." steps={STEPS} stuck={STUCK} />
            </div>
          </Collapsible>
          <section className="flex flex-col gap-3">
            <Heading level={2}>Add the file here</Heading>
            <StatementImporter accounts={accounts} />
          </section>
        </>
      )}
      {imports.length > 0 && (
        <section className="flex flex-col gap-2">
          <Heading level={2}>Imported so far</Heading>
          <Card padding={0}>
            <ul className="divide-y divide-border">
              {imports.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="flex min-w-0 flex-col">
                    <Text>{i.account}</Text>
                    <Text type="supporting" color="secondary">
                      {i.added === 1 ? "1 payment" : `${i.added} payments`}, {fullDay(i.from)} to {fullDay(i.to)}
                    </Text>
                  </span>
                  <UndoImport id={i.id} account={i.account} added={i.added} />
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}
    </Screen>
  );
}
