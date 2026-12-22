import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Screen } from "@/components/screen";
import { fullDay } from "@/lib/days";
import { StatementImporter } from "@/modules/money/components/statement-importer";
import { UndoImport } from "@/modules/money/components/undo-import";
import type { PastImport } from "@/modules/money/lib/bank-file/import";
import type { Account } from "@/modules/money/store";

export function ImportScreen({ accounts, imports }: { accounts: Account[]; imports: PastImport[] }) {
  return (
    <Screen>
      <div className="flex flex-col gap-1">
        <Heading level={1}>Import transactions</Heading>
        <Text color="secondary">
          Fill in past months from your bank&apos;s own files. On your bank&apos;s website, open the account&apos;s
          transaction history and download it as CSV.
        </Text>
      </div>
      {accounts.length === 0 ? (
        <Banner
          status="info"
          title="Add the account first"
          description="Then its past transactions have somewhere to go."
          endContent={<Button label="Add an account" href="/money/accounts/new" />}
        />
      ) : (
        <StatementImporter accounts={accounts} />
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
                      {i.added === 1 ? "1 transaction" : `${i.added} transactions`}, {fullDay(i.from)} to {fullDay(i.to)}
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
