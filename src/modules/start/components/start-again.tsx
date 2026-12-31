"use client";

import { Play } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { useSave } from "@/components/use-save";
import { startTour } from "@/lib/start/tour";
import { restartGuide } from "@/modules/start/actions";
import { GUIDE_LESSONS, LESSONS, SAMPLE_LESSONS } from "@/modules/start/lessons";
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
      <p className="text-sm font-medium">Show me around</p>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {(sample ? SAMPLE_LESSONS : GUIDE_LESSONS).map((id) => (
          <li key={id}>
            <button
              type="button"
              onClick={() => startTour(id)}
              className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-border px-3 text-left text-sm font-medium hover:bg-accent"
            >
              <Play aria-hidden className="h-3.5 w-3.5 shrink-0 fill-current text-brand" />
              {LESSONS[id].label}
            </button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button
          label="Replay it all"
          variant="primary"
          isLoading={pending}
          isDisabled={other.busy}
          onClick={() => save(restartGuide, "/home?tour=tabs")}
        />
        {sample ? (
          <Button label="Use my own data" isLoading={other.busy} isDisabled={pending} onClick={other.close} />
        ) : (
          <>
            <Button label="Look around with sample data" isLoading={other.busy} isDisabled={pending} onClick={other.open} />
            <Button label="See the welcome" href="/welcome?again=1" />
          </>
        )}
        <Button label="The guide" href="/guide" />
        <Button label="What’s new" onClick={() => tell("open-whats-new")} />
      </div>
    </div>
  );
}
