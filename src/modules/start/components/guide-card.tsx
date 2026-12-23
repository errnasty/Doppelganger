"use client";

import { useId, useState } from "react";
import { Check, ChevronDown, Circle } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Collapse } from "@/components/collapse";
import { Meter } from "@/components/meter";
import { useSave } from "@/components/use-save";
import { tickStep } from "@/lib/start/actions";
import { hideGuide } from "@/modules/start/actions";
import type { Guide } from "@/modules/start/queries";
import type { Step } from "@/modules/start/steps";
import { useSample } from "./use-sample";

/** The next thing worth doing, with the rest one tap away. Steps tick themselves. */
export function GuideCard({ guide: { sample, steps } }: { guide: Guide }) {
  const { error, pending, save } = useSave();
  const own = useSample();
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const list = useId();
  const done = steps.filter((s) => s.done).length;
  const next = steps.find((s) => s.id === chosen && !s.done) ?? steps.find((s) => !s.done);
  const failed = error ?? own.error;
  return (
    <Card padding={4}>
      <section aria-label="Getting started" className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <Heading level={2}>{sample ? "Things to try" : "Getting started"}</Heading>
            <Button
              label={next ? "Hide" : "Close"}
              aria-label={next ? "Hide the getting-started guide" : "Close the getting-started guide"}
              variant="ghost"
              size="sm"
              className="-mr-3"
              isDisabled={pending}
              onClick={() => save(hideGuide)}
            />
          </div>
          <Meter label={`${done} of ${steps.length} steps done`} value={(done / steps.length) * 100} colour="var(--color-accent)" />
        </div>
        {failed && <Banner status="error" title={failed} />}

        <div aria-live="polite">
          {next ? (
            <div key={next.id} className="flex flex-col items-start gap-3 motion-safe:animate-appear">
              <div className="flex flex-col gap-1">
                <Text weight="semibold">{next.title}</Text>
                <Text color="secondary">{next.text}</Text>
              </div>
              <StepButton step={next} pending={pending} onTick={(id) => save(() => tickStep(id))} />
            </div>
          ) : (
            <div className="flex flex-col items-start gap-3">
              <Text>
                {sample
                  ? "That’s the tour. Ready to see your own?"
                  : "You know your way around. You can start this again from Settings, under Help."}
              </Text>
              {sample && <Button label="Use my own data" variant="primary" isLoading={own.busy} onClick={own.close} />}
            </div>
          )}
        </div>

        <div className="flex flex-col">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={list}
            onClick={() => setOpen(!open)}
            className="tap-area flex items-center justify-between gap-3 self-stretch text-left text-sm text-muted-foreground hover:text-foreground"
          >
            <span className="tabular-nums">
              {done} of {steps.length} done
            </span>
            <span className="flex items-center gap-1">
              {open ? "Hide the steps" : "See all steps"}
              <ChevronDown aria-hidden className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
            </span>
          </button>
          <Collapse open={open}>
            <ul id={list} className="flex flex-col pt-2">
              {steps.map((s) => (
                <li key={s.id}>
                  <StepRow step={s} current={s === next} onChoose={() => setChosen(s.id)} />
                </li>
              ))}
            </ul>
          </Collapse>
        </div>
      </section>
    </Card>
  );
}

function StepRow({ step, current, onChoose }: { step: Step; current: boolean; onChoose: () => void }) {
  if (step.done) {
    return (
      <span className="flex min-h-11 items-center gap-3 text-muted-foreground">
        <Check aria-hidden className="h-4 w-4 shrink-0 text-success" />
        {step.title}
        <span className="sr-only">, done</span>
      </span>
    );
  }
  return (
    <button
      type="button"
      aria-current={current ? "step" : undefined}
      onClick={onChoose}
      className={`flex min-h-11 w-full items-center gap-3 text-left hover:text-brand ${current ? "font-semibold" : ""}`}
    >
      <Circle aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />
      {step.title}
    </button>
  );
}

function StepButton({ step, pending, onTick }: { step: Step; pending: boolean; onTick: (id: string) => void }) {
  const { go, action } = step;
  if ("href" in go) return <Button label={action} variant="primary" href={go.href} />;
  if ("event" in go) return <Button label={action} variant="primary" onClick={() => window.dispatchEvent(new CustomEvent(go.event))} />;
  return <Button label={action} variant="primary" isLoading={pending} onClick={() => onTick(go.tick)} />;
}
