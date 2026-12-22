"use client";

import { useState, useTransition } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { explainFailure } from "@/lib/problems/browser";
import { connectGarmin, submitGarminCode } from "@/modules/body/actions";

/** Sign in to Garmin once; Vitals keeps an encrypted session after that. */
export function GarminConnect({
  awaitingCode,
  again,
  offerFiles = false,
}: {
  awaitingCode: boolean;
  again: boolean;
  /** Says what to do without a Garmin account. */
  offerFiles?: boolean;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [needsCode, setNeedsCode] = useState(awaitingCode);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    startTransition(async () => {
      setMessage(null);
      const result = await (needsCode ? submitGarminCode(code) : connectGarmin(email, password)).catch((err) => ({
        ok: false as const,
        error: explainFailure("Connecting Garmin", err),
      }));
      if (!result.ok) {
        setMessage({ ok: false, text: result.error });
        // A rejected code can't be used again: Garmin wants a new sign-in.
        if (needsCode) {
          setNeedsCode(false);
          setCode("");
        }
        return;
      }
      setPassword("");
      setNeedsCode(result.data.status === "mfa_required");
      setMessage({ ok: true, text: result.data.detail });
    });
  }

  return (
    <Card padding={4}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <Heading level={2}>{again ? "Sign in to Garmin again" : "Connect Garmin"}</Heading>
          <Text color="secondary">
            {again
              ? "Garmin ended the last session. Your history is safe; new data waits until you sign in."
              : "Takes a minute. Your history then loads in the background, usually within a night."}
          </Text>
        </div>
        {message && <Banner status={message.ok ? "info" : "error"} title={message.text} />}
        {needsCode ? (
          <TextInput
            label="Code from Garmin"
            value={code}
            onChange={setCode}
            autoComplete="one-time-code"
            hasAutoFocus
          />
        ) : (
          <>
            <TextInput label="Garmin email" type="email" value={email} onChange={setEmail} autoComplete="username" />
            <TextInput
              label="Garmin password"
              type="password"
              value={password}
              onChange={setPassword}
              autoComplete="current-password"
            />
            <Text type="supporting" color="secondary">
              This uses an unofficial connection to Garmin Connect. Your password is used once to sign
              in; only the encrypted session is kept.
            </Text>
          </>
        )}
        <Button
          type="submit"
          variant="primary"
          size="lg"
          label={needsCode ? "Confirm code" : "Connect"}
          isLoading={pending}
          isDisabled={needsCode ? code.trim().length < 4 : !email.trim() || !password}
        />
        {offerFiles && (
          <Text>
            No Garmin?{" "}
            <Link hasUnderline className="!inline" href="/body/activities/upload">Upload activities from Strava or another app</Link>, or{" "}
            <Link hasUnderline className="!inline" href="/body/apple-health">use Apple Health</Link>.
          </Text>
        )}
      </form>
    </Card>
  );
}
