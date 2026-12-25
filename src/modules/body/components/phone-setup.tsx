"use client";

import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Collapsible } from "@astryxdesign/core/Collapsible";
import { Text } from "@astryxdesign/core/Text";
import { Copyable } from "@/components/copyable";
import { Do, Guide, LookAgain, type GuideStep } from "@/components/guide";
import { useConfirm } from "@/components/ui/app-dialogs";
import { useSave } from "@/components/use-save";
import { connectPhone, disconnectPhone } from "@/modules/body/actions";
import { appLink } from "@/modules/body/lib/apple/app-link";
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
    // Before anything has arrived there is nothing to break.
    const sure =
      !link?.lastAt ||
      (await confirm({
        title: "Set up your iPhone again?",
        body: "It stops sending until you finish the steps. What it already sent stays in Body.",
        confirmLabel: "Set up again",
      }));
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
            Apple doesn&apos;t let websites read Health, so an app on your iPhone has to send it. We use one called Health Auto Export. It takes about 5
            minutes, on your iPhone.
          </Text>
          <Text color="secondary">
            Sending by itself is part of its paid plan, with a free trial to try it first. Rather not pay? Do the export above again once a month instead.
            Nothing is added twice.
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
          {!key && !link.lastAt && <Text color="secondary">Not finished yet? Open this page on your iPhone and carry on from there.</Text>}
          <div className="flex flex-wrap gap-2">
            {!key && (
              <Button label={link.lastAt ? "Set up again" : "Carry on with setup"} size="sm" isLoading={pending} onClick={() => void renew()} />
            )}
            <Button label="Disconnect" size="sm" variant="ghost" onClick={() => void disconnect()} />
          </div>
        </div>
      </Card>
      {key && <Steps value={key} arrived={Boolean(link.lastAt)} />}
    </div>
  );
}

function Steps({ value, arrived }: { value: string; arrived: boolean }) {
  const address = `${window.location.origin}/api/inbound/health`;
  const steps: GuideStep[] = [
    {
      title: "Get the app",
      body: (
        <>
          <Do>
            {[
              "Install Health Auto Export with the button below.",
              <>
                Open it once. When your iPhone asks about Health, tap <b>Turn On All</b>, then <b>Allow</b>.
              </>,
              "Start its free trial or its Premium plan. Then come back to this page.",
            ]}
          </Do>
          <div>
            <Button label="Open the App Store" variant="primary" href={APP} target="_blank" rel="noopener noreferrer" />
          </div>
        </>
      ),
    },
    {
      title: "Send your daily figures",
      body: (
        <>
          <Text>
            Tap the button. Health Auto Export opens with everything already filled in, so there&apos;s nothing to type. Check that it&apos;s switched on, save
            it, and come back here.
          </Text>
          <div>
            <Button label="Fill in daily figures" variant="primary" href={appLink("healthmetrics", address, value)} />
          </div>
        </>
      ),
    },
    {
      title: "Send your workouts",
      body: (
        <>
          <Text>The same again, for workouts. Save this one too.</Text>
          <div>
            <Button label="Fill in workouts" variant="primary" href={appLink("workouts", address, value)} />
          </div>
        </>
      ),
    },
    {
      title: "Wait for the first one",
      body: (
        <>
          {!arrived && <LookAgain every={10_000} />}
          <Text>
            {arrived
              ? "It works. Your iPhone sends by itself from now on."
              : "Your iPhone sends every few hours, while it’s unlocked. The top of this page says when the first one arrives, so you can close it and look later."}
          </Text>
        </>
      ),
    },
  ];
  return (
    <div className="flex flex-col gap-4">
      <Guide
        id="iphone"
        label="Setting up your iPhone"
        steps={steps}
        stuck={[
          { problem: "The button does nothing, or says the address isn’t valid", answer: "The app isn’t on this iPhone yet. Do “Get the app” first, and open this page on the iPhone itself." },
          { problem: "The app opens but nothing is filled in", answer: "Close the app completely, come back here and tap the button again. If it stays empty, use By hand below." },
          { problem: "Nothing has arrived after a day", answer: "Open the app, check that both are switched on, and that its plan or trial is active." },
        ]}
      />
      <Collapsible trigger={<Text weight="semibold">By hand, or with a Shortcut</Text>} defaultIsOpen={false}>
        <section aria-label="By hand" className="flex flex-col gap-3 pt-2">
          <Text color="secondary">For people who like to set these things up themselves. Copy both now, because the second isn&apos;t shown again. It can add to your health data but never read it.</Text>
          <div className="flex flex-col gap-1">
            <Text>Address</Text>
            <Copyable text={address} />
          </div>
          <div className="flex flex-col gap-1">
            <Text>Authorization header</Text>
            <Copyable text={`Bearer ${value}`} />
          </div>
          <Text>
            In Health Auto Export, add two automations of the type REST API with these, one for health metrics and one for workouts, both as JSON.
          </Text>
          <Text>
            In a Shortcut, use Get Contents of URL with the method POST, the header above and a JSON body with any of these as numbers: {FIGURES}. Run it every
            day.
          </Text>
        </section>
      </Collapsible>
    </div>
  );
}
