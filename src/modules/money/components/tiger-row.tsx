"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Text } from "@astryxdesign/core/Text";
import { Connecting } from "@/components/symbols/connecting";
import { useConfirm } from "@/components/ui/app-dialogs";
import { useSave } from "@/components/use-save";
import { cancelTiger, checkTiger, disconnectTiger, startTiger, syncTigerNow } from "@/modules/money/actions";
import { BrokerRow, updated } from "@/modules/money/components/broker-row";
import { Copyable } from "@/components/copyable";
import { Do } from "@/components/guide";
import type { Tiger } from "@/modules/money/store";

export function TigerRow({ tiger, timezone }: { tiger: Tiger | null; timezone: string }) {
  const confirm = useConfirm();
  const { error, pending, save } = useSave();
  if (tiger?.waiting) return <Waiting signin={tiger.waiting} />;

  const connected = tiger?.signedIn;
  const problem = error ?? tiger?.lastError;
  return (
    <BrokerRow
      id="tiger"
      name="Tiger Brokers"
      note={tiger?.lastSyncAt || connected ? updated(tiger?.lastSyncAt ?? null, timezone) : "About 2 minutes. You sign in on Tiger's own page, so your password never comes here."}
    >
      {problem && <Banner status={connected ? "error" : "warning"} title={problem} />}
      {!problem && tiger?.lastNote && <Banner status="info" title={tiger.lastNote} />}
      <div className="flex flex-wrap items-center gap-2">
        {connected ? (
          <Button label="Update now" size="sm" isLoading={pending} onClick={() => save(syncTigerNow)} />
        ) : (
          <Button label={tiger ? "Sign in again" : "Connect Tiger"} size="sm" isLoading={pending} onClick={() => save(startTiger)} />
        )}
        {tiger && (
          <Button
            label="Disconnect"
            size="sm"
            variant="ghost"
            onClick={async () => {
              const sure = await confirm({
                title: "Disconnect Tiger?",
                body: "The sign-in is cancelled at Tiger too, and updates stop. Your holdings stay as they are.",
                confirmLabel: "Disconnect",
              });
              if (sure) save(disconnectTiger);
            }}
          />
        )}
      </div>
    </BrokerRow>
  );
}

/** While the person approves the sign-in on Tiger's page. Moves on by itself. */
function Waiting({ signin }: { signin: NonNullable<Tiger["waiting"]> }) {
  const router = useRouter();
  const { error, pending, save } = useSave();
  const [state, setState] = useState<"waiting" | "expired" | "reading" | "read">(signin.expired ? "expired" : "waiting");
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (state !== "waiting") return;
    let every = signin.every;
    let timer: ReturnType<typeof setTimeout>;
    let gone = false;
    const look = async () => {
      const now = await checkTiger().catch(() => null);
      if (gone) return;
      if (now && !now.ok) {
        setProblem(now.error);
        return router.refresh();
      }
      if (now?.data.state === "in") {
        setState("reading");
        const read = await syncTigerNow().catch(() => null);
        if (!gone && read) {
          if (read.ok) setState("read");
          else setProblem(read.error);
        }
        return router.refresh();
      }
      if (now?.data.state === "expired") return setState("expired");
      if (now?.data.state === "none") return router.refresh();
      if (now?.data.state === "waiting") every = now.data.every;
      timer = setTimeout(look, every * 1000);
    };
    timer = setTimeout(look, every * 1000);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [state, signin.every, router]);

  const said = problem ?? error;
  const signedIn = state === "reading" || state === "read";
  return (
    <BrokerRow id="tiger" name="Tiger Brokers" note={signedIn ? "Signed in. Reading your account, which takes up to a minute." : "Read this first, then open Tiger's page."}>
      {state === "waiting" && (
        <div className="flex flex-col gap-3">
          <Do>
            {[
              "Sign in the way you always do.",
              signin.filledIn ? "Check that it shows the code below." : "Type in the code below when it asks for one.",
              "Allow it to see your account and your orders.",
              <>
                Leave <b>Trade execution</b> off. That one would allow buying and selling, so this app says no to it.
              </>,
            ]}
          </Do>
          <Copyable text={signin.code} />
          <div>
            <Button label="Open Tiger" variant="primary" href={signin.link} target="_blank" rel="noopener noreferrer" />
          </div>
        </div>
      )}
      {signedIn && !said && <Connecting service="Tiger" done={state === "read"} />}
      <div role="status">
        {state === "waiting" && !said && <Text color="secondary">Waiting for you to approve it. This page moves on by itself.</Text>}
        {state === "expired" && <Text>That code has run out.</Text>}
      </div>
      {said && <Banner status="error" title={said} />}
      {!signedIn && (
        <div className="flex flex-wrap items-center gap-2">
          {state === "expired" && <Button label="Get a new code" size="sm" isLoading={pending} onClick={() => save(startTiger, () => setState("waiting"))} />}
          <Button label="Cancel" size="sm" variant="ghost" onClick={() => save(cancelTiger)} />
        </div>
      )}
    </BrokerRow>
  );
}
