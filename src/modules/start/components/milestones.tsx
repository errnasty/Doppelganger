"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { toast } from "@/lib/toast";
import { tickStep } from "@/lib/start/actions";
import { tickFor, type Tick } from "@/lib/start/state";

const SAID: Record<Tick, string> = {
  search: "You found search. That’s one step done.",
  install: "It’s on your home screen. That’s one step done.",
  run: "You opened a workout. That’s one step done.",
  money: "You’ve seen Money. That’s one step done.",
};

/** Ticks the steps that only the browser sees happen: a window opened, a screen visited, the app installed. */
export function Milestones({ sample, done }: { sample: boolean; done: string[] }) {
  const screen = usePathname();
  // What's open beside its list has been opened too.
  const open = useSearchParams().get("open");
  const path = open ? `${screen}/${open}` : screen;
  const ticked = useRef(new Set(done));
  const tick = useRef(async (id: Tick) => {
    if (ticked.current.has(id)) return;
    ticked.current.add(id);
    const result = await tickStep(id).catch(() => null);
    if (result?.ok) toast.success(SAID[id]);
    // It gets another go the next time it happens.
    else ticked.current.delete(id);
  });

  useEffect(() => {
    const search = () => void tick.current("search");
    const install = () => void tick.current("install");
    window.addEventListener("open-command-palette", search);
    window.addEventListener("toggle-command-palette", search);
    window.addEventListener("appinstalled", install);
    if (!sample && window.matchMedia("(display-mode: standalone) and (pointer: coarse)").matches) install();
    return () => {
      window.removeEventListener("open-command-palette", search);
      window.removeEventListener("toggle-command-palette", search);
      window.removeEventListener("appinstalled", install);
    };
  }, [sample]);

  // Only the sample's steps are about looking at a screen.
  useEffect(() => {
    const id = sample ? tickFor(path) : null;
    if (id) void tick.current(id);
  }, [sample, path]);
  return null;
}
