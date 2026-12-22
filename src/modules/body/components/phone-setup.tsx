"use client";

import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { Copyable } from "@/components/copyable";
import { useConfirm } from "@/components/ui/app-dialogs";
import { useSave } from "@/components/use-save";
import { connectPhone, disconnectPhone } from "@/modules/body/actions";
import type { PhoneLink } from "@/modules/body/lib/apple/phone";

const APP = "https://apps.apple.com/app/id1115567069";
const FIGURES = "resting_heart_rate, hrv, steps, weight_kg, body_fat, vo2_max";

const when = (at: Date, timeZone: string) =>
  at.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone });

/** Lets someone's iPhone send Apple Health by itself, with a key that can only add. */
export function PhoneSetup({ link, timezone }: { link: PhoneLink | null; timezone: string }) {
  const confirm = useConfirm();
  const { error, pending, save } = useSave();
  const [key, setKey] = useState<string | null>(null);

  async function renew() {
    const sure = await confirm({
      title: "Make a new key?",
      body: "The old one stops working at once, so your phone needs the new one before it can send again.",
      confirmLabel: "Make a new key",
    });
    if (sure) save(connectPhone, setKey);
  }
  async function disconnect() {
    const sure = await confirm({
      title: "Disconnect your iPhone?",
      body: "It can’t send any more. What it already sent stays in Body.",
      confirmLabel: "Disconnect",
    });
    if (sure) save(disconnectPhone, () => setKey(null));
  }

  if (!link) {
    return (
      <Card padding={4}>
        <div className="flex flex-col items-start gap-4">
          <Text>
            Websites can&apos;t read Apple Health, so something on your iPhone has to send it: an app that does it by itself, or a Shortcut you
            make.
          </Text>
          {error && <Banner status="error" title={error} />}
          <Button label="Set up my iPhone" isLoading={pending} onClick={() => save(connectPhone, setKey)} />
        </div>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Card padding={4}>
        <div className="flex flex-col gap-4">
          <div role="status">
            <Text weight="semibold">{link.lastAt ? `Last received ${when(link.lastAt, timezone)}` : "Waiting for your iPhone"}</Text>
          </div>
          {(error ?? link.problem) && <Banner status="error" title={error ?? link.problem} />}
          {key ? (
            <>
              <div className="flex flex-col gap-1">
                <Text>Address</Text>
                <Copyable text={`${window.location.origin}/api/inbound/health`} />
              </div>
              <div className="flex flex-col gap-1">
                <Text>Authorization header</Text>
                <Copyable text={`Bearer ${key}`} />
                <Text type="supporting" color="secondary">
                  Copy this now. It isn&apos;t shown again. It can add to your health data but never read it.
                </Text>
              </div>
            </>
          ) : (
            !link.lastAt && <Text color="secondary">Lost the key? Make a new one.</Text>
          )}
          <div className="flex flex-wrap gap-2">
            {!key && <Button label="Make a new key" size="sm" isLoading={pending} onClick={() => void renew()} />}
            <Button label="Disconnect" size="sm" variant="ghost" onClick={() => void disconnect()} />
          </div>
        </div>
      </Card>

      {(key || !link.lastAt) && (
        <>
          <section className="flex flex-col gap-3">
            <Heading level={3}>With an app</Heading>
            <ol className="flex list-decimal flex-col gap-2 pl-5">
              <li>
                <Text>
                  Get{" "}
                  <Link hasUnderline href={APP} isExternalLink>
                    Health Auto Export
                  </Link>
                  . Sending by itself needs its paid Premium plan.
                </Text>
              </li>
              <li>
                <Text>Add an automation of the type REST API. Paste the address as its URL, and add a header named Authorization with the value above.</Text>
              </li>
              <li>
                <Text>
                  For the data, choose health metrics: resting heart rate, heart rate variability, sleep, steps, weight, body fat and VO2 max. Set the
                  format to JSON, with one figure a day.
                </Text>
              </li>
              <li>
                <Text>Add a second automation the same way for workouts.</Text>
              </li>
            </ol>
            <Text color="secondary">It sends while your iPhone is unlocked, so figures can arrive a few hours late.</Text>
          </section>

          <section className="flex flex-col gap-3">
            <Heading level={3}>With a Shortcut, for free</Heading>
            <ol className="flex list-decimal flex-col gap-2 pl-5">
              <li>
                <Text>In Shortcuts, find today&apos;s figures with Find Health Samples.</Text>
              </li>
              <li>
                <Text>
                  Add Get Contents of URL with the address, the method POST and the Authorization header. Set the request body to JSON, with any of
                  these as numbers: {FIGURES}.
                </Text>
              </li>
              <li>
                <Text>Under Automation, run it every day.</Text>
              </li>
            </ol>
            <Text color="secondary">Sleep and workouts need the app, or an export now and then.</Text>
          </section>
        </>
      )}
    </div>
  );
}
