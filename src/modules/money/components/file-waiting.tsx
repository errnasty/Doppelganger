"use client";

import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Text } from "@astryxdesign/core/Text";
import { useSave } from "@/components/use-save";
import { fileWaiting } from "@/modules/money/actions";

/** One tap for everything waiting that the app can file by itself. */
export function FileWaiting({ count, of }: { count: number; of: number }) {
  const { error, pending, save } = useSave();
  return (
    <Card padding={4}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col">
          <Text weight="semibold">
            {count === of ? "The app can file all of these" : `The app can file ${count} of these ${of}`}
          </Text>
          <Text color="secondary">It goes by the name of each place. You can check them after, or take it all back.</Text>
        </div>
        {error && <Banner status="error" title={error} />}
        <div>
          <Button label={`File ${count} for me`} variant="primary" isLoading={pending} onClick={() => save(() => fileWaiting())} />
        </div>
      </div>
    </Card>
  );
}
