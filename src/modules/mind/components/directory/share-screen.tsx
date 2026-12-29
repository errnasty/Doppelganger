"use client";

import { useRouter } from "next/navigation";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { SaveButton } from "@/components/save-button";
import { Screen } from "@/components/screen";
import { useSave } from "@/components/use-save";
import { saveUrlToDirectoryAction } from "@/modules/mind/actions/directory";

/**
 * A page shared from another app, before it's saved. It waits for a tap: any
 * site can send someone to this address, so opening it mustn't save anything.
 */
export function ShareScreen({ address, title }: { address: string | null; title: string }) {
  const router = useRouter();
  const { error, pending, saved, save } = useSave();
  if (!address) {
    return (
      <Screen>
        <Heading level={1}>Save to your Directory</Heading>
        <Text color="secondary">There was no web address in what you shared. Open the page itself, then share it from there.</Text>
        <div>
          <Button label="Open your Directory" href="/directory" />
        </div>
      </Screen>
    );
  }
  return (
    <Screen>
      <Heading level={1}>Save to your Directory</Heading>
      <Card padding={4}>
        <div className="flex min-w-0 flex-col">
          {title && title !== address && <Text weight="semibold">{title}</Text>}
          <Text color="secondary" className="break-all">
            {address}
          </Text>
        </div>
      </Card>
      {error && <Banner status="error" title={error} />}
      <div className="flex gap-2">
        <SaveButton
          label="Save"
          variant="primary"
          pending={pending}
          saved={saved}
          onClick={() =>
            save(async () => {
              const r = await saveUrlToDirectoryAction(address);
              return r.ok ? { ok: true, data: r } : r;
            }, (r) => router.replace(`/directory?item=${r.itemId}`), { tick: true })
          }
        />
        <Button label="Not now" variant="ghost" href="/directory" isDisabled={pending} />
      </div>
    </Screen>
  );
}
