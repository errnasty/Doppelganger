"use client";

import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { dayLabel, daysBetween } from "@/lib/days";
import { useConfirm } from "@/components/ui/app-dialogs";
import { disconnectBroker, syncBrokerNow } from "@/modules/money/actions";
import { useSave } from "@/components/use-save";
import { BrokerRow, updated } from "@/modules/money/components/broker-row";
import type { Broker } from "@/modules/money/store";

const SETUP = "/money/investments/ibkr";

export function IbkrRow({ broker, today, timezone }: { broker: Broker | null; today: string; timezone: string }) {
  const confirm = useConfirm();
  const { error, pending, save } = useSave();
  const left = broker && daysBetween(today, broker.expiresOn);
  return (
    <BrokerRow id="ibkr" name="IBKR" note={broker ? updated(broker.lastSyncAt, timezone) : "Interactive Brokers. About 10 minutes to set up, on a computer."}>
      {broker && left !== null && left <= 14 && (
        <Banner
          status={left < 0 ? "error" : "warning"}
          title={left < 0 ? "IBKR needs a new key from you" : `IBKR needs a new key from you by ${dayLabel(broker.expiresOn)}`}
          description="It takes a couple of minutes. Until then your holdings stay as they are."
        />
      )}
      {(error ?? broker?.lastError) && <Banner status="error" title={error ?? broker?.lastError} />}
      {broker ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button label="Update now" size="sm" isLoading={pending} onClick={() => save(syncBrokerNow)} />
          <Button label="Renew" size="sm" variant="ghost" href={SETUP} />
          <Button
            label="Disconnect"
            size="sm"
            variant="ghost"
            onClick={async () => {
              const sure = await confirm({
                title: "Disconnect IBKR?",
                body: "The saved token is deleted and updates stop. Your holdings stay as they are.",
                confirmLabel: "Disconnect",
              });
              if (sure) save(disconnectBroker);
            }}
          />
        </div>
      ) : (
        <div>
          <Button label="Connect IBKR" size="sm" href={SETUP} />
        </div>
      )}
    </BrokerRow>
  );
}
