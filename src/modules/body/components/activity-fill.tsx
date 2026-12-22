"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { explainFailure } from "@/lib/problems/browser";
import { completeActivity } from "@/modules/body/actions";

/**
 * Gets what is missing from an activity as it is opened. Older ones hold only a
 * summary, because Garmin allows so many requests a day.
 */
export function ActivityFill({ id }: { id: string }) {
  const router = useRouter();
  const [problem, setProblem] = useState<string | null>(null);
  const [asking, setAsking] = useState(true);

  async function ask() {
    setProblem(null);
    setAsking(true);
    const result = await completeActivity(id).catch((err) => ({
      ok: false as const,
      error: explainFailure("Asking Garmin", err),
    }));
    if (result.ok && result.data.state !== "failed") {
      // Leaves this mounted only if something still couldn't be had.
      router.refresh();
    } else setProblem(result.ok ? "Garmin didn't answer. What was already here is shown below." : result.error);
    setAsking(false);
  }

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void ask();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on opening
  }, []);

  if (problem) {
    return (
      <Banner
        status="warning"
        title="Some details are missing"
        description={problem}
        endContent={<Button label="Try again" size="sm" onClick={() => void ask()} />}
      />
    );
  }
  return asking ? (
    <Banner status="info" title="Getting the details from Garmin" description="Laps, route and heart rate take a few seconds." />
  ) : null;
}
