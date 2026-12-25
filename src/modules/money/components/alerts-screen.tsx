"use client";

import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Collapsible } from "@astryxdesign/core/Collapsible";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { Do, Guide, LookAgain, type GuideStep } from "@/components/guide";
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

const GMAIL = "https://mail.google.com/mail/";
const BANK_HELP = "https://www.dbs.com.sg/personal/support/bank-ibanking-notification-alerts.html";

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
  const { error, pending, save } = useSave();
  const works = Boolean(check?.bankAt);
  const status = check && address && <AlertsTest check={check} address={address} timezone={timezone} />;
  return (
    <Screen>
      <div className="flex flex-col gap-1">
        <Heading level={1}>Bank alerts</Heading>
        <Text color="secondary">
          Your bank emails you when you pay. Send those emails on to this app and each payment is added for you. DBS and
          POSB are read automatically; other banks&apos; alerts wait for you to add them.
        </Text>
      </div>
      {error && <Banner status="error" title={error} />}
      {!available ? (
        <Banner status="info" title="Email forwarding isn't set up on the server yet" />
      ) : !address ? (
        <div className="flex flex-col gap-3">
          <Text>It takes about 10 minutes, once. You need Gmail and a computer. First, this app makes an email address just for you.</Text>
          <Button label="Get my forwarding address" variant="primary" size="lg" isLoading={pending} onClick={() => save(startAlerts)} />
        </div>
      ) : works ? (
        <>
          {status}
          <Collapsible trigger={<Heading level={2}>The setup steps</Heading>} defaultIsOpen={false}>
            <div className="pt-3">
              <Setup address={address} check={check} />
            </div>
          </Collapsible>
        </>
      ) : (
        <>
          <Setup address={address} check={check} />
          {status}
        </>
      )}
    </Screen>
  );
}

function Setup({ address, check }: { address: string; check: AlertCheck | null }) {
  const code = check?.code ?? null;
  const link = check?.link ?? null;
  const heard = Boolean(link || code);
  const steps: GuideStep[] = [
    {
      title: "Ask your bank to email you",
      body: (
        <>
          <Do>
            {[
              <>
                In your bank&apos;s app, find <b>Manage Alerts</b> or <b>Notifications</b>.
              </>,
              "Turn on email for card payments and for transfers, PayNow included.",
              "Set the amount as low as it goes. Banks often start at hundreds of dollars, and smaller payments then send nothing.",
            ]}
          </Do>
          <Link hasUnderline href={BANK_HELP} isExternalLink>
            How to do it with DBS or POSB
          </Link>
        </>
      ),
    },
    {
      title: "Give Gmail your address",
      body: (
        <>
          <Text>This is the address this app made for you. Copy it:</Text>
          <Copyable text={address} />
          <Do>
            {[
              <>
                Open Gmail&apos;s forwarding page with the button below. If it opens your inbox instead, click the gear, <b>See all settings</b>, then{" "}
                <b>Forwarding and POP/IMAP</b>.
              </>,
              <>
                Click <b>Add a forwarding address</b>, paste the address, and click <b>Next</b>, <b>Proceed</b> and <b>OK</b>.
              </>,
              <>
                Leave <b>Disable forwarding</b> chosen. Only your bank&apos;s emails should come here, and a later step sees to that.
              </>,
            ]}
          </Do>
          <div>
            <Button label="Open Gmail’s forwarding page" variant="primary" href={`${GMAIL}#settings/fwdandpop`} target="_blank" rel="noopener noreferrer" />
          </div>
        </>
      ),
    },
    {
      title: "Say yes to Gmail’s question",
      done: Boolean(check?.reachedAt) && !heard,
      body: (
        <>
          {!heard && <LookAgain />}
          <div role="status">
            <Text>
              {link
                ? "Gmail has written back. Click the button, then Confirm on the page it opens."
                : code
                  ? "Gmail has written back. Type this code into Gmail’s forwarding page and click Verify:"
                  : "Gmail checks that the address is yours. Its question comes here by itself, usually within two minutes. Keep this page open."}
            </Text>
          </div>
          {link && (
            <div>
              <Button label="Confirm in Gmail" variant="primary" href={link} target="_blank" rel="noopener noreferrer" />
            </div>
          )}
          {link && code && <Text color="secondary">If that doesn&apos;t work, type this code into Gmail&apos;s forwarding page:</Text>}
          {code && <Copyable text={code} />}
        </>
      ),
    },
    {
      title: "Tell Gmail which emails to send",
      body: (
        <>
          <Do>
            {[
              "Open Gmail with the button below. It searches for your bank’s payment emails. Seeing none yet is fine.",
              <>
                At the right end of the search box, click the small icon with lines (<b>Show search options</b>).
              </>,
              <>
                Click <b>Create filter</b>. If Gmail asks whether you&apos;re sure, click <b>OK</b>.
              </>,
              <>
                Tick <b>Forward it to</b> and choose the address from before.
              </>,
              <>
                Click <b>Create filter</b> again. That&apos;s it.
              </>,
            ]}
          </Do>
          <div>
            <Button label="Open Gmail with the search" variant="primary" href={`${GMAIL}#search/${encodeURIComponent(FILTER)}`} target="_blank" rel="noopener noreferrer" />
          </div>
          <Text color="secondary">If the search box is empty, copy all of this into it and press Enter:</Text>
          <Copyable text={FILTER} />
          <Text type="supporting" color="secondary">
            It covers card, PayNow and NETS payments and money you receive, and leaves out one-time passwords.
          </Text>
        </>
      ),
    },
    {
      title: "Pay for something",
      body: (
        <Text>
          Gmail only sends on emails that arrive from now on, so your next payment is the test. A small PayNow is enough. It should show up here
          within a few minutes.
        </Text>
      ),
    },
  ];
  return (
    <Guide
      id="alerts"
      label="Setting up bank alerts"
      on="computer"
      need="Gmail, and your bank’s app on your phone."
      steps={steps}
      stuck={[
        {
          problem: "“Forward it to” is grey, or my address isn’t in the list",
          answer: "Gmail hasn’t had its yes yet. Go back to “Say yes to Gmail’s question”, then reload Gmail.",
        },
        {
          problem: "Only some of my payments arrive",
          answer: (
            <>
              You may have an older filter. In Gmail, open{" "}
              <Link hasUnderline href={`${GMAIL}#settings/filters`} isExternalLink>
                Filters and Blocked Addresses
              </Link>
              , delete the old one, and do “Tell Gmail which emails to send” again.
            </>
          ),
        },
        {
          problem: "A payment never came by email",
          answer: (
            <>
              Banks don&apos;t email about every payment. Bus and train rides and very small payments are often left out.{" "}
              <Link hasUnderline href="/money/transactions/import">
                Bring in your bank&apos;s file
              </Link>{" "}
              now and then to fill those in. Payments already here are skipped.
            </>
          ),
        },
      ]}
    />
  );
}
