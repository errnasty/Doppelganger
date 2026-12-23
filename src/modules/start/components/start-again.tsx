"use client";

import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { useSave } from "@/components/use-save";
import { restartGuide } from "@/modules/start/actions";
import { useSample } from "./use-sample";

/** Settings, Help: everything a newcomer sees, for whenever someone wants it again. */
export function StartAgain({ sample }: { sample: boolean }) {
  const { error, pending, save } = useSave();
  const other = useSample();
  const failed = error ?? other.error;
  const tell = (event: string) => window.dispatchEvent(new CustomEvent(event));
  return (
    <div className="flex flex-col gap-3">
      {failed && <Banner status="error" title={failed} />}
      <div className="flex flex-wrap gap-2">
        <Button
          label="Replay getting started"
          variant="primary"
          isLoading={pending}
          isDisabled={other.busy}
          onClick={() => save(restartGuide, "/home")}
        />
        {sample ? (
          <Button label="Use my own data" isLoading={other.busy} isDisabled={pending} onClick={other.close} />
        ) : (
          <>
            <Button label="Look around with sample data" isLoading={other.busy} isDisabled={pending} onClick={other.open} />
            <Button label="See the welcome" href="/welcome?again=1" />
          </>
        )}
        <Button label="Read the guide" href="/guide" />
        <Button label="What’s new" onClick={() => tell("open-whats-new")} />
      </div>
    </div>
  );
}
