"use client";

import dynamic from "next/dynamic";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { keepPlace, keptPlace } from "@/lib/start/tour";
import { replaceUrl } from "@/lib/ui/replace-url";
import type { LessonId } from "@/modules/start/lessons";

const Coach = dynamic(() => import("./coach"), { ssr: false });

/** `led` once it has taken someone to where it begins. */
export type Place = { lesson: LessonId; step: number; led?: boolean };

const keepLed = (place: Place) => keepPlace({ ...place, led: true });

/** Waits to be asked for the tour, by `startTour` or by `?tour=` in an address. All it does until then is listen. */
export function Tour({ sample, done }: { sample: boolean; done: string[] }) {
  // `run` tells one start from the next, also of the same lesson.
  const [now, setNow] = useState<(Place & { run: number }) | null>(null);
  const pathname = usePathname();
  const asked = useSearchParams().get("tour");
  const start = (place: Place) => {
    keepPlace(place);
    setNow((was) => ({ ...place, run: (was?.run ?? 0) + 1 }));
  };

  useEffect(() => {
    const left: Place | null = keptPlace();
    if (left) start(left);
    const onStart = (e: Event) => start({ lesson: (e as CustomEvent<LessonId>).detail, step: 0 });
    window.addEventListener("start-tour", onStart);
    return () => window.removeEventListener("start-tour", onStart);
  }, []);

  useEffect(() => {
    if (!asked) return;
    // Out of the address, so that going back or reloading doesn't start it again.
    const url = new URL(window.location.href);
    url.searchParams.delete("tour");
    replaceUrl(url.toString());
    start({ lesson: asked as LessonId, step: 0 });
  }, [asked, pathname]);

  if (!now) return null;
  return (
    <Coach
      key={now.run}
      place={now}
      sample={sample}
      done={done}
      onStep={keepLed}
      onStart={(lesson) => start({ lesson, step: 0 })}
      onClose={() => {
        keepPlace(null);
        setNow(null);
      }}
    />
  );
}
