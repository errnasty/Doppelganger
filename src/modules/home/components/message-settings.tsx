"use client";

import { useEffect, useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Selector } from "@astryxdesign/core/Selector";
import { Switch } from "@astryxdesign/core/Switch";
import { Text } from "@astryxdesign/core/Text";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useSave } from "@/components/use-save";
import { saveMessages } from "@/modules/home/actions";
import { clock } from "@/modules/home/format";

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

export type MessageChoices = {
  reminderMinutes: number | null;
  morningMinutes: number | null;
  trainingResult: boolean;
  weekMessage: boolean;
};

const MESSAGES = [
  { id: "morningMinutes", label: "Morning", about: "How ready you are to train, what’s planned and what’s due.", at: 8 * 60 + 30 },
  { id: "trainingResult", label: "After training", about: "How it went, and how close you are to the next level. It can take up to an hour." },
  { id: "weekMessage", label: "Your week", about: "What changed and one thing to try, on Sundays at 6 pm." },
  { id: "reminderMinutes", label: "Evening reminder", about: "To confirm your hours, only if you haven’t yet.", at: 21 * 60 },
] as const;

export function MessageSettings({ saved, pushKey }: { saved: MessageChoices; pushKey: string }) {
  const { error, pending, save, setError } = useSave();
  const [busy, setBusy] = useState(false);
  const [device, setDevice] = useState<Device>("unknown");

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setDevice("unsupported");
    currentSubscription()
      .then((s) => setDevice(s ? "on" : "off"))
      .catch(() => setDevice("off"));
  }, []);

  /** Turning the first one on also asks this device to accept them. */
  async function turnOn(change: Partial<MessageChoices>) {
    setBusy(true);
    setError(null);
    try {
      const made = await subscribe(pushKey);
      save(() => saveMessages(change, made), () => setDevice("on"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Notifications couldn't be turned on.");
    } finally {
      setBusy(false);
    }
  }

  const any = MESSAGES.some((m) => saved[m.id] !== null && saved[m.id] !== false);
  return (
    <Card id="reminder" className="scroll-mt-6">
      <CardHeader>
        <CardTitle className="text-base">Messages to your phone</CardTitle>
        <CardDescription>
          Two a day at most, and none when there&apos;s nothing to say. They never mention money, but can show on your lock screen.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {error && <Banner status="error" title={error} />}
        {device === "unsupported" && !any ? (
          <Text>On an iPhone, this needs the app on your home screen. In Safari, tap Share (the square with an arrow, or look behind the three dots), then Add to Home Screen. Open the app from there and come back to this setting.</Text>
        ) : (
          <ul className="flex flex-col gap-5">
            {MESSAGES.map((m) => {
              const value = saved[m.id];
              const on = value !== null && value !== false;
              const change = (next: boolean): Partial<MessageChoices> => ({ [m.id]: "at" in m ? (next ? m.at : null) : next });
              return (
                <li key={m.id} className="flex flex-col gap-3">
                  <Switch
                    label={m.label}
                    description={m.about}
                    labelPosition="start"
                    labelSpacing="spread"
                    value={on}
                    isDisabled={device === "unknown" || pending || busy}
                    onChange={(next) => (next && device !== "on" ? void turnOn(change(true)) : save(() => saveMessages(change(next), null)))}
                  />
                  {on && "at" in m && (
                    <Selector
                      label={`${m.label} at`}
                      options={TIMES}
                      value={String(value)}
                      onChange={(v) => save(() => saveMessages({ [m.id]: Number(v) }, null))}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {any && device === "off" && (
          <div className="flex items-center justify-between gap-3">
            <Text color="secondary">This device isn&apos;t set up for them.</Text>
            <Button label="Notify this device" isDisabled={pending || busy} onClick={() => void turnOn({})} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
