"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@astryxdesign/core/Button";
import { Collapsible } from "@astryxdesign/core/Collapsible";
import { Step, Stepper } from "@astryxdesign/core/Stepper";
import { Text } from "@astryxdesign/core/Text";
import { Copyable } from "@/components/copyable";
import { keepDraft, readDraft } from "@/lib/ui/drafts";

export type GuideStep = {
  title: string;
  /** What to do on another page comes before the button that leaves for it. */
  body: ReactNode;
  /** The app can see this has happened, so the guide goes past it by itself. */
  done?: boolean;
};

type Props = {
  /** Keeps the place, for someone who goes to another app or site halfway. */
  id: string;
  label: string;
  /** What to have at hand, in a line or two. */
  need?: string;
  /** Where it has to be done, when that may not be where they are. */
  on?: "computer" | "iphone";
  steps: GuideStep[];
  stuck?: { problem: string; answer: ReactNode }[];
};

/** How to connect something, for someone who has never done such a thing: one step open at a time. */
export function Guide({ id, label, need, on, steps, stuck }: Props) {
  const draft = `guide.${id}`;
  const [at, setAt] = useState(0);
  const [back, setBack] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const last = steps.length - 1;

  // The server can't know the place, so the first drawing starts at the top.
  useEffect(() => {
    const left = readDraft<number>(draft);
    if (typeof left === "number" && left > 0) setAt(Math.min(left, last));
  }, [draft, last]);

  let shown = Math.min(at, last);
  // Looking back at a step that is done keeps it open.
  if (!back) while (shown < last && steps[shown].done) shown++;

  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    panel.current?.focus({ preventScroll: true });
    panel.current?.closest("li")?.scrollIntoView({ block: "nearest" });
  }, [shown]);

  function go(to: number) {
    moved.current = true;
    setBack(to < shown);
    setAt(to);
    keepDraft(draft, to);
  }

  return (
    <div className="flex flex-col gap-4">
      {on && <Elsewhere on={on} />}
      {need && (
        <Text>
          <span className="font-semibold">You’ll need:</span> {need}
        </Text>
      )}
      <Stepper orientation="vertical" label={label} activeStep={shown} onStepClick={go}>
        {steps.map((s, i) => (
          <Step key={s.title} step={i} label={s.title}>
            {i === shown && (
              <div ref={panel} tabIndex={-1} className="flex min-w-0 flex-col gap-3 pb-2 pt-1 outline-none">
                {s.body}
                {last > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {i < last && <Button label="Next step" variant="secondary" onClick={() => go(i + 1)} />}
                    {i > 0 && <Button label="Back" variant="ghost" onClick={() => go(i - 1)} />}
                  </div>
                )}
              </div>
            )}
          </Step>
        ))}
      </Stepper>
      {stuck && (
        <Collapsible trigger={<Text weight="semibold">Stuck?</Text>} defaultIsOpen={false}>
          <dl className="flex flex-col gap-3 pt-2">
            {stuck.map((s) => (
              <div key={s.problem}>
                <dt>
                  <Text weight="semibold">{s.problem}</Text>
                </dt>
                <dd>
                  <Text as="div" color="secondary">
                    {s.answer}
                  </Text>
                </dd>
              </div>
            ))}
          </dl>
        </Collapsible>
      )}
    </div>
  );
}

/** Small things to do in order, inside one step. */
export function Do({ children }: { children: ReactNode[] }) {
  return (
    <ul className="flex list-disc flex-col gap-1.5 pl-5">
      {children.map((c, i) => (
        <li key={i}>
          <Text as="div">{c}</Text>
        </li>
      ))}
    </ul>
  );
}

const never = () => () => {};
/** This page's own address, to type in somewhere else. */
const useAddress = () => useSyncExternalStore(never, () => window.location.host + window.location.pathname, () => "");
export const useIsIphone = () => useSyncExternalStore(never, () => /iPhone/.test(navigator.userAgent), () => false);

function Elsewhere({ on }: { on: "computer" | "iphone" }) {
  const address = useAddress();
  const iphone = useIsIphone();
  if (on === "iphone" && iphone) return null;
  return (
    <div className={`flex flex-col gap-2 rounded-lg bg-muted p-4 ${on === "computer" ? "lg:hidden" : ""}`}>
      <Text weight="semibold">{on === "computer" ? "Do this on a computer" : "Do this on your iPhone"}</Text>
      <Text color="secondary">
        {on === "computer"
          ? "The websites it uses don’t show everything on a phone. On your computer, open this address and sign in:"
          : "On your iPhone, open this address in Safari and sign in:"}
      </Text>
      {address && <Copyable text={address} />}
    </div>
  );
}

/** Looks for news while the step that waits for it is open, for a while. */
export function LookAgain({ every = 5000, minutes = 15 }: { every?: number; minutes?: number }) {
  const router = useRouter();
  useEffect(() => {
    const until = Date.now() + minutes * 60_000;
    const look = () => document.visibilityState === "visible" && Date.now() < until && router.refresh();
    const timer = setInterval(look, every);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [every, minutes, router]);
  return null;
}
