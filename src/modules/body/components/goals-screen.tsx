"use client";

import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Card } from "@astryxdesign/core/Card";
import { DateInput, type DateInputProps } from "@astryxdesign/core/DateInput";
import { Heading } from "@astryxdesign/core/Heading";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { SaveButton } from "@/components/save-button";
import { Screen } from "@/components/screen";
import { useSave } from "@/components/use-save";
import { fullDay } from "@/lib/days";
import { cn } from "@/lib/utils";
import type { BodySettings } from "@/lib/vitals/types";
import { formatRaceTime, parseRaceTime } from "@/modules/body/format";
import { AWARDS, points, repsFor, runFor, type Result } from "@/modules/body/lib/plan/ippt";
import type { Goals } from "@/modules/body/lib/plan/schema";
import { saveTrainingGoals } from "@/modules/body/plan-actions";
import { RaceGoalForm } from "./goal-forms";

type IsoDate = NonNullable<DateInputProps["value"]>;
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const NO_AWARD = "none";
const TARGETS = [...AWARDS.map((a) => ({ value: String(a.points), label: a.points === 90 ? a.label : `${a.label}, ${a.points} points` })), { value: NO_AWARD, label: "Not training for it" }];

/** What the plan is made for, and what it has to fit into. */
export function GoalsScreen({ goals, settings }: { goals: Goals; settings: BodySettings }) {
  const [form, setForm] = useState(goals);
  const [time, setTime] = useState(goals.runS ? formatRaceTime(goals.runS) : "");
  const { error, pending, saved, save } = useSave();
  const set = (change: Partial<Goals>) => setForm((was) => ({ ...was, ...change }));
  const run = time ? parseRaceTime(time) : null;
  const wrong = Boolean(time) && !run;
  const { ipptTarget: target, ipptAge: age, pushUps, sitUps } = form;
  const result = age !== null && pushUps !== null && sitUps !== null && run ? { age, pushUps, sitUps, runS: run } : null;
  return (
    <Screen>
      <Heading level={1}>Goals</Heading>
      <section className="flex flex-col gap-3">
        <Heading level={2}>Race</Heading>
        <RaceGoalForm settings={settings} />
      </section>
      <form
        className="flex flex-col gap-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (!wrong) save(() => saveTrainingGoals({ ...form, runS: run }), "/body/plan", { tick: true });
        }}
      >
        <section className="flex flex-col gap-3">
          <Heading level={2}>IPPT</Heading>
          <Card padding={4}>
            <div className="flex flex-col gap-3">
              <Selector label="Award" options={TARGETS} value={target ? String(target) : NO_AWARD} onChange={(v) => set({ ipptTarget: v === NO_AWARD ? null : Number(v) })} />
              {target !== null && (
                <>
                  <DateInput
                    label="Test day"
                    isOptional
                    hasClear
                    width="100%"
                    format={fullDay}
                    value={(form.ipptDate ?? undefined) as IsoDate | undefined}
                    onChange={(v) => set({ ipptDate: v ?? null })}
                  />
                  <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
                    <NumberInput label="Age on the day" isIntegerOnly min={16} max={60} value={age} onChange={(v) => set({ ipptAge: v })} hasClear />
                    <TextInput
                      label="2.4 km"
                      placeholder="11:30"
                      value={time}
                      onChange={setTime}
                      status={wrong ? { type: "error", message: "Write it as 11:30" } : undefined}
                    />
                    <NumberInput label="Push-ups, 1 min" isIntegerOnly min={0} max={200} value={pushUps} onChange={(v) => set({ pushUps: v })} hasClear />
                    <NumberInput label="Sit-ups, 1 min" isIntegerOnly min={0} max={200} value={sitUps} onChange={(v) => set({ sitUps: v })} hasClear />
                  </div>
                  {result && <Score result={result} target={target} />}
                </>
              )}
            </div>
          </Card>
        </section>
        <section className="flex flex-col gap-3">
          <Heading level={2}>Other goals</Heading>
          <TextArea
            label="Goals, injuries and preferences"
            placeholder="Type it, or paste your plan from another chat"
            rows={5}
            maxLength={8000}
            value={form.notes}
            onChange={(notes) => set({ notes })}
          />
        </section>
        <section className="flex flex-col gap-3">
          <Heading level={2}>Schedule</Heading>
          <Card padding={4}>
            <div className="flex flex-col gap-4">
              <fieldset className="min-w-0">
                <legend className="mb-1.5">
                  <Text>Training days</Text>
                </legend>
                <div className="grid grid-cols-7 gap-1">
                  {DAYS.map((name, i) => {
                    const on = form.days.includes(i);
                    return (
                      <button
                        key={name}
                        type="button"
                        aria-pressed={on}
                        onClick={() => set({ days: on ? form.days.filter((d) => d !== i) : [...form.days, i].sort() })}
                        className={cn("min-h-11 min-w-0 rounded-lg border text-sm transition-colors", on ? "border-brand bg-brand/10 font-semibold" : "border-border text-muted-foreground hover:bg-accent")}
                      >
                        {name}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
              <NumberInput label="Longest session" units="min" isIntegerOnly min={10} max={240} step={5} value={form.longestMinutes} onChange={(v) => v && set({ longestMinutes: v })} />
              <TextInput label="Equipment at home" isOptional placeholder="Pull-up bar, two 10 kg dumbbells" value={form.equipment} onChange={(equipment) => set({ equipment })} />
            </div>
          </Card>
        </section>
        {error && <Banner status="error" title={error} />}
        <SaveButton type="submit" label="Save goals" variant="primary" pending={pending} saved={saved} />
      </form>
    </Screen>
  );
}

/** Points now, and what would make up the rest. */
function Score({ result, target }: { result: Result; target: number }) {
  const now = points(result);
  const [push, sit, run] = [repsFor(target, "pushUps", result), repsFor(target, "sitUps", result), runFor(target, result)];
  const ways = now.total >= target ? [] : [push && `${push} push-ups`, sit && `${sit} sit-ups`, run && `2.4 km in ${formatRaceTime(run)}`].filter(Boolean);
  return (
    <div className="flex flex-col gap-1 border-t border-border pt-3">
      <div className="flex items-baseline justify-between gap-3">
        <Text>Points now</Text>
        <Text weight="semibold" hasTabularNumbers>
          {now.total} of {target}
        </Text>
      </div>
      <Text type="supporting" color="secondary">
        Push-ups {now.pushUps}, sit-ups {now.sitUps}, run {now.run}
      </Text>
      {ways.length > 0 && (
        <Text type="supporting" color="secondary">
          Enough for {target}: {ways.join(", or ")}
        </Text>
      )}
    </div>
  );
}
