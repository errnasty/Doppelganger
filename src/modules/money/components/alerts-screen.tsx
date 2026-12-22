"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { useRouter } from "next/navigation";
import { Screen } from "@/components/screen";
import { startAlerts } from "@/modules/money/actions";
import { useSave } from "@/components/use-save";

/** What Gmail's filter should match: alerts only, never statements or codes. */
const FILTER = "from:(ibanking.alert@dbs.com) subject:(transaction alert)";

export function AlertsScreen({
  address,
  code,
  link,
  receiving,
  available,
}: {
  address: string | null;
  code: string | null;
  /** Gmail's own confirmation page. */
  link: string | null;
  receiving: boolean;
  available: boolean;
}) {
  const router = useRouter();
  const { error, pending, save } = useSave();
  return (
    <Screen>
      <div className="flex flex-col gap-1">
        <Heading level={1}>Bank alerts</Heading>
        <Text color="secondary">
          Forward your bank&apos;s alert emails here and each payment becomes a transaction. DBS and POSB are read
          automatically; other banks&apos; alerts wait for you to add them.
        </Text>
      </div>
      {receiving && <Banner status="success" title="Alerts are arriving" />}
      {error && <Banner status="error" title={error} />}
      {!available ? (
        <Banner status="info" title="Email forwarding isn't set up on the server yet" />
      ) : !address ? (
        <Button label="Get my forwarding address" variant="primary" size="lg" isLoading={pending} onClick={() => save(startAlerts)} />
      ) : (
        <Card padding={4}>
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
              </div>
            </li>
          </ol>
        </Card>
      )}
    </Screen>
  );
}

function Copyable({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-md bg-muted py-1 pl-3 pr-1">
      <code className="min-w-0 flex-1 break-all text-sm">{text}</code>
      <Button
        label={copied ? "Copied" : "Copy"}
        size="sm"
        variant="ghost"
        icon={copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        onClick={() => {
          navigator.clipboard.writeText(text).then(
            () => setCopied(true),
            () => {},
          );
        }}
      />
    </div>
  );
}
