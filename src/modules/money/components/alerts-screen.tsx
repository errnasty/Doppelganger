"use client";

import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { useRouter } from "next/navigation";
import { Screen } from "@/components/screen";
import { startAlerts } from "@/modules/money/actions";
import { useSave } from "@/components/use-save";
import { Copyable } from "@/components/copyable";
import { AlertsTest } from "@/modules/money/components/alerts-test";
import type { AlertCheck } from "@/modules/money/store";

/**
 * What Gmail's filter should match: the subjects DBS gives payments. Contactless
 * NETS payments come from a second address. Both also mail other things, such as
 * one-time passwords, so this names what to forward and never the reverse.
 */
const FILTER =
  'from:(ibanking.alert@dbs.com OR dbsalert@dbs.com) subject:("transaction alert" OR "transaction alerts" OR "ibanking alerts" OR "received a transfer" OR "scan & pay")';

export function AlertsScreen({
  address,
  check,
  available,
  timezone,
}: {
  address: string | null;
  check: AlertCheck | null;
  available: boolean;
  timezone: string;
}) {
  const code = check?.code ?? null;
  const link = check?.link ?? null;
  const router = useRouter();
  const { error, pending, save } = useSave();
  return (
    <Screen>
      <div className="flex flex-col gap-1">
        <Heading level={1}>Bank alerts</Heading>
        <Text color="secondary">
          Forward your bank&apos;s alert emails here and each payment is added for you. DBS and POSB are read
          automatically; other banks&apos; alerts wait for you to add them.
        </Text>
      </div>
      {error && <Banner status="error" title={error} />}
      {!available ? (
        <Banner status="info" title="Email forwarding isn't set up on the server yet" />
      ) : !address ? (
        <Button label="Get my forwarding address" variant="primary" size="lg" isLoading={pending} onClick={() => save(startAlerts)} />
      ) : (
        <>
          {check && <AlertsTest check={check} address={address} timezone={timezone} />}
          <Card padding={4}>
            <div className="flex flex-col gap-4">
              <Heading level={2}>Setting it up</Heading>
              <ol className="flex list-decimal flex-col gap-5 pl-5">
                <li>
                  <Text>In your bank&apos;s app, turn on email alerts for card payments and transfers of any amount.</Text>
                </li>
                <li>
                  <div className="flex flex-col gap-2">
                    <Text>
                      On a computer, open Gmail → Settings → Forwarding and POP/IMAP → Add a forwarding address, and
                      enter:
                    </Text>
                    <Copyable text={address} />
                  </div>
                </li>
                <li>
                  <div className="flex flex-col gap-2">
                    <Text>
                      {link
                        ? "Gmail has written back. Open its page and confirm, then reload Gmail:"
                        : code
                          ? "Gmail has written back. Type this code into Gmail:"
                          : "Gmail writes back with a link or a code, which appears here within a minute or two."}
                    </Text>
                    {link && (
                      <div>
                        <Button label="Confirm in Gmail" size="sm" href={link} target="_blank" rel="noopener noreferrer" />
                      </div>
                    )}
                    {link && code && <Text>Or type this code into Gmail:</Text>}
                    {code && <Copyable text={code} />}
                    {!link && !code && (
                      <div className="flex items-center gap-3">
                        <Text color="secondary">Not here yet.</Text>
                        <Button label="Check again" size="sm" onClick={() => router.refresh()} />
                      </div>
                    )}
                  </div>
                </li>
                <li>
                  <div className="flex flex-col gap-2">
                    <Text>
                      Leave general forwarding off. Instead search Gmail for this, choose Create filter, and tick Forward
                      it to that address:
                    </Text>
                    <Copyable text={FILTER} />
                    <Text color="secondary">
                      Use the whole text. It covers card, PayNow and NETS payments and money received, and leaves out
                      one-time passwords.
                    </Text>
                    <Text color="secondary">
                      Made a filter before? In Gmail → Settings → Filters and Blocked Addresses, delete the old one, then
                      make a new one with this text.
                    </Text>
                  </div>
                </li>
              </ol>
              <Text color="secondary">
                Banks don&apos;t email about every payment. Bus and train rides and very small payments are often left
                out. Import your bank&apos;s file from Payments now and then to fill those in; payments already here are
                skipped.
              </Text>
            </div>
          </Card>
        </>
      )}
    </Screen>
  );
}
