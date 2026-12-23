"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Text } from "@astryxdesign/core/Text";
import { useConfirm } from "@/components/ui/app-dialogs";
import { useSave } from "@/components/use-save";
import { cancelMoomoo, checkMoomoo, disconnectMoomoo, startMoomoo, syncMoomooNow } from "@/modules/money/actions";
import { BrokerRow, updated } from "@/modules/money/components/broker-row";
import type { Moomoo } from "@/modules/money/store";

const LOOK_EVERY = 3000;

export function MoomooRow({ moomoo, timezone }: { moomoo: Moomoo | null; timezone: string }) {
  const confirm = useConfirm();
  const { error, pending, save } = useSave();
  if (moomoo?.waiting) return <Waiting signin={moomoo.waiting} />;
  if (moomoo?.signedIn && !moomoo.lastSyncAt && !moomoo.lastError && !error) return <FirstUpdate />;

  const connected = moomoo?.signedIn;
  const problem = error ?? moomoo?.lastError;
  return (
    <BrokerRow
      name="moomoo"
      note={moomoo?.lastSyncAt || connected ? updated(moomoo?.lastSyncAt ?? null, timezone) : "You sign in on moomoo's own page, so your password never comes here."}
    >
      {problem && <Banner status={connected ? "error" : "warning"} title={problem} />}
      {!problem && moomoo?.lastNote && <Banner status="info" title={moomoo.lastNote} />}
      <div className="flex flex-wrap items-center gap-2">
        {connected ? (
          <Button label="Update now" size="sm" isLoading={pending} onClick={() => save(syncMoomooNow)} />
        ) : (
          <Button label={moomoo ? "Sign in again" : "Connect moomoo"} size="sm" isLoading={pending} onClick={() => save(startMoomoo)} />
        )}
        {moomoo && (
          <Button
            label="Disconnect"
            size="sm"
            variant="ghost"
            onClick={async () => {
              const sure = await confirm({
                title: "Disconnect moomoo?",
                body: "This app forgets the sign-in and updates stop. Your holdings stay as they are. To end it at moomoo too, use the Developer Console on moomoo's website.",
                confirmLabel: "Disconnect",
              });
              if (sure) save(disconnectMoomoo);
            }}
          />
        )}
      </div>
    </BrokerRow>
  );
}

/** While the person is on moomoo's page, in another tab or another browser. Moves on by itself. */
function Waiting({ signin }: { signin: NonNullable<Moomoo["waiting"]> }) {
  const router = useRouter();
  const { error, pending, save } = useSave();
  const [expired, setExpired] = useState(signin.expired);

  useEffect(() => {
    if (expired) return;
    let timer: ReturnType<typeof setTimeout>;
    let gone = false;
    const look = async () => {
      const now = await checkMoomoo().catch(() => null);
      if (gone) return;
      if (now?.ok && now.data === "expired") return setExpired(true);
      if (now?.ok && now.data !== "waiting") return router.refresh();
      timer = setTimeout(look, LOOK_EVERY);
    };
    timer = setTimeout(look, LOOK_EVERY);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [expired, router]);

  return (
    <BrokerRow name="moomoo" note="You approve it on moomoo's own page.">
      {!expired && (
        <ol className="flex list-decimal flex-col gap-3 pl-5 text-sm">
          <li>
            <div className="flex flex-col gap-2">
              <Text>Open moomoo&apos;s page and sign in.</Text>
              <div>
                <Button label="Open moomoo" variant="primary" size="sm" href={signin.link} target="_blank" rel="noopener noreferrer" />
              </div>
            </div>
          </li>
          <li>
            <Text>
              Pick your account and allow trade:read, which shows your holdings and past orders. Leave trade:write off: with
              trading on, this app turns the sign-in down.
            </Text>
          </li>
          <li>
            <Text>moomoo brings you back here. If this app asks you to sign in again, do that and it finishes by itself.</Text>
          </li>
        </ol>
      )}
      <div role="status">
        {expired ? (
          <Text>That sign-in took too long.</Text>
        ) : (
          <Text color="secondary">Waiting for you to approve it. This page moves on by itself.</Text>
        )}
      </div>
      {error && <Banner status="error" title={error} />}
      <div className="flex flex-wrap items-center gap-2">
        {expired && <Button label="Start again" size="sm" isLoading={pending} onClick={() => save(startMoomoo, () => setExpired(false))} />}
        <Button label="Cancel" size="sm" variant="ghost" onClick={() => save(cancelMoomoo)} />
      </div>
    </BrokerRow>
  );
}

/** Signed in, with nothing read yet. The first update starts by itself. */
function FirstUpdate() {
  const router = useRouter();
  useEffect(() => {
    let gone = false;
    // What went wrong is kept with the connection, so it shows once this has refreshed.
    syncMoomooNow()
      .catch(() => null)
      .finally(() => !gone && router.refresh());
    return () => {
      gone = true;
    };
  }, [router]);
  return (
    <BrokerRow name="moomoo" note="Signed in.">
      <div role="status">
        <Text color="secondary">Reading your account. This can take a minute or two the first time.</Text>
      </div>
    </BrokerRow>
  );
}
