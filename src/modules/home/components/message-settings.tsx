"use client";

import { useEffect, useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Selector } from "@astryxdesign/core/Selector";
import { Switch } from "@astryxdesign/core/Switch";
import { Text } from "@astryxdesign/core/Text";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useSave } from "@/components/use-save";
import { saveReminder } from "@/modules/home/actions";
import { clock } from "@/modules/home/format";

const DEFAULT = 21 * 60;
const TIMES = Array.from({ length: 48 }, (_, i) => ({ value: String(i * 30), label: clock(i * 30) }));

/** What this browser can do: nothing yet known, can't, could, or already does. */
type Device = "unknown" | "unsupported" | "off" | "on";

async function currentSubscription() {
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ?? null;
}

async function subscribe(pushKey: string) {
  if ((await Notification.requestPermission()) !== "granted") {
    throw new Error("Notifications are blocked. Allow them for Doppelgänger in your device's settings, then try again.");
  }
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) throw new Error("Reload the page, then try again.");
  const key = Uint8Array.from(atob(pushKey.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  // One made with an older server key would never be delivered.
  await (await registration.pushManager.getSubscription())?.unsubscribe();
  const made = (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })).toJSON();
  return { endpoint: made.endpoint!, p256dh: made.keys!.p256dh, auth: made.keys!.auth };
}

export function ReminderSettings({ minutes, pushKey }: { minutes: number | null; pushKey: string }) {
  const { error, pending, save, setError } = useSave();
  const [busy, setBusy] = useState(false);
  const [device, setDevice] = useState<Device>("unknown");

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setDevice("unsupported");
    currentSubscription()
      .then((s) => setDevice(s ? "on" : "off"))
      .catch(() => setDevice("off"));
  }, []);

  async function turnOn() {
    setBusy(true);
    setError(null);
    try {
      const made = await subscribe(pushKey);
      save(() => saveReminder(minutes ?? DEFAULT, made), () => setDevice("on"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Notifications couldn't be turned on.");
    } finally {
      setBusy(false);
    }
  }

  const on = minutes !== null;
  return (
    <Card id="reminder" className="scroll-mt-6">
      <CardHeader>
        <CardTitle className="text-base">Evening reminder</CardTitle>
        <CardDescription>One notification to confirm your hours, only if you haven&apos;t yet.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {error && <Banner status="error" title={error} />}
        {device === "unsupported" && !on ? (
          <Text>On an iPhone, this needs the app on your home screen. In Safari, tap Share (the square with an arrow, or look behind the three dots), then Add to Home Screen. Open the app from there and come back to this setting.</Text>
        ) : (
          <Switch
            label="Remind me"
            labelPosition="start"
            labelSpacing="spread"
            value={on}
            isDisabled={device === "unknown" || pending || busy}
            onChange={(next) => (next ? void turnOn() : save(() => saveReminder(null, null)))}
          />
        )}
        {on && (
          <Selector
            label="At"
            options={TIMES}
            value={String(minutes)}
            onChange={(v) => save(() => saveReminder(Number(v), null))}
          />
        )}
        {on && device === "off" && (
          <div className="flex items-center justify-between gap-3">
            <Text color="secondary">This device isn&apos;t set up for it.</Text>
            <Button label="Notify this device" isDisabled={pending || busy} onClick={() => void turnOn()} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
