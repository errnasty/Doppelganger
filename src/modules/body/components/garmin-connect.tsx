"use client";

import { useState, useTransition } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Connecting } from "@/components/symbols/connecting";
import { explainFailure } from "@/lib/problems/browser";
import { connectGarmin, submitGarminCode } from "@/modules/body/actions";

/** Sign in to Garmin once; Vitals keeps an encrypted session after that. */
export function GarminConnect({
  awaitingCode,
  again,
  onBack,
}: {
  awaitingCode: boolean;
  again: boolean;
  /** Back to the other ways in, for someone without a Garmin account. */
  onBack?: () => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [needsCode, setNeedsCode] = useState(awaitingCode);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const connected = message?.ok === true && !needsCode;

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
              : "Sign in with the email and password you use in the Garmin Connect app. It takes a minute, and your history then loads by itself overnight."}
          </Text>
        </div>
        {message && <Banner status={message.ok ? "info" : "error"} title={message.text} />}
        {needsCode ? (
          <TextInput
            label="Code from Garmin"
            description="Garmin has just sent it by email or text message. Look in your spam folder if it isn’t there."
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
              Garmin has no official way to connect an app like this one, so it signs in as you would. Your password is used once and never
              stored. Not sure of it?{" "}
              <Link hasUnderline href="https://connect.garmin.com/signin" isExternalLink>
                Try it on Garmin&apos;s website
              </Link>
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
        {(pending || connected) && <Connecting service="Garmin" done={connected} />}
        {onBack && !needsCode && <Button label="Choose another way" variant="ghost" isDisabled={pending} onClick={onBack} />}
      </form>
    </Card>
  );
}
