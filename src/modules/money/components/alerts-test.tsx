"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Check, Circle } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Copyable } from "@/components/copyable";
import { useSave } from "@/components/use-save";
import { dayLabel } from "@/lib/days";
import { startAlertTest } from "@/modules/money/actions";
import { signed } from "@/modules/money/format";
import type { AlertCheck } from "@/modules/money/store";

const LOOK_EVERY = 4000;

/** Which half of the forwarding is proven, and a way to try it now. */
export function AlertsTest({ check, address, timezone }: { check: AlertCheck; address: string; timezone: string }) {
  const router = useRouter();
  const { error, pending, save } = useSave();
  const { waiting, confirmed, reachedAt, bankAt, test, recent } = check;

  // Looks again by itself while a test is running, and on coming back from Gmail.
  useEffect(() => {
    if (!waiting) return;
    const look = () => document.visibilityState === "visible" && router.refresh();
    const timer = setInterval(look, LOOK_EVERY);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [waiting, router]);

  const at = (when: Date) =>
    when.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: timezone });

  return (
    <Card padding={4}>
      <div className="flex flex-col gap-4">
        <Heading level={2}>Is it working?</Heading>
        <ul className="flex flex-col gap-3">
          <Step done={confirmed || !!reachedAt} title="Emails sent to your address reach the app">
            {reachedAt
              ? `Working. Last one ${at(reachedAt)}.`
              : confirmed
                ? "Working. Gmail's confirmation arrived."
                : "Nothing has arrived yet. Send a test below."}
          </Step>
          <Step done={!!bankAt} title="Gmail forwards your bank's alerts by itself">
            {bankAt
              ? `Working. Last alert ${at(bankAt)}. If only some kinds of payment arrive, replace your Gmail filter with the text below.`
              : "Not seen yet. Gmail only forwards emails that arrive after you make the filter, so your next payment is the test. A small PayNow is enough."}
          </Step>
        </ul>

        <div aria-live="polite" className="flex flex-col gap-3">
          {waiting ? (
            <>
              <Text>
                In Gmail, open any payment alert from your bank, tap Forward, and send it to this address. This screen
                updates when it arrives, usually within a minute.
              </Text>
              <Copyable text={address} />
              <Text color="secondary">Waiting for your email…</Text>
            </>
          ) : (
            test && <Result test={test} at={at(test.at)} />
          )}
        </div>
        {error && <Banner status="error" title={error} />}
        {!waiting && (
          <div>
            <Button label={test ? "Test again" : "Send a test"} isLoading={pending} onClick={() => save(startAlertTest)} />
          </div>
        )}

        {recent.length > 0 && (
          <div className="flex flex-col gap-2">
            <Heading level={3}>Latest emails</Heading>
            <ul className="flex flex-col divide-y divide-border">
              {recent.map((e) => (
                <li key={e.id} className="flex items-baseline justify-between gap-3 py-2">
                  <span className="flex min-w-0 flex-col">
                    <Text className="break-words">{e.subject || "No subject"}</Text>
                    <Text color="secondary">{at(e.receivedAt)}</Text>
                  </span>
                  <Text color="secondary" className="shrink-0">
                    {OUTCOME[e.status]}
                  </Text>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Card>
  );
}

const OUTCOME = { booked: "Added", waiting: "In Review", ignored: "Not a payment", dismissed: "Dismissed", here: "Already here" };

function Step({ done, title, children }: { done: boolean; title: string; children: string }) {
  const Icon = done ? Check : Circle;
  return (
    <li className="flex gap-3">
      <Icon aria-hidden className={`mt-0.5 h-5 w-5 shrink-0 ${done ? "text-brand" : "text-muted-foreground"}`} />
      <span className="flex flex-col">
        <Text weight="semibold">
          {title}
          <span className="sr-only">{done ? ": working" : ": not yet"}</span>
        </Text>
        <Text color="secondary">{children}</Text>
      </span>
    </li>
  );
}

function Result({ test, at }: { test: NonNullable<AlertCheck["test"]>; at: string }) {
  const { reading, account } = test;
  if (!reading)
    return (
      <Banner
        status="warning"
        title={`Your test arrived ${at}, but no payment could be read in it`}
        description="Forwarding to the app works. To check the reading too, forward a card, PayNow or NETS alert from DBS or POSB."
      />
    );
  const read = `${reading.description}, ${signed(reading.amount, reading.currency)}, ${dayLabel(reading.day)}. Nothing was added, because it was a test.`;
  return account ? (
    <Banner status="success" title={`Your test arrived ${at} and was read correctly`} description={`${read} A real one would go into ${account}.`} />
  ) : (
    <Banner
      status="warning"
      title={`Your test arrived ${at}, but no account matches it`}
      description={`${read} ${reading.last4 ? `Add ${reading.last4} to the last 4 digits of one account` : "The alert names no card or account"}, or payments like it will wait in Review.`}
    />
  );
}
