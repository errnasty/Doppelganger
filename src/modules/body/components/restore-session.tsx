"use client";

import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { useSave } from "@/components/use-save";
import { restoreWorkout } from "@/modules/body/actions";

/** A watch's gym session that was deleted from the log, and the way back. */
export function RestoreSession({ id }: { id: string }) {
  const { error, pending, save } = useSave();
  return (
    <Banner
      status={error ? "error" : "info"}
      title={error ?? "Deleted from your gym log"}
      description="Its sets don't count towards your volume or Strength."
      endContent={<Button label="Put it back" isDisabled={pending} onClick={() => save(() => restoreWorkout(id), `/body/gym/${id}`)} />}
    />
  );
}
