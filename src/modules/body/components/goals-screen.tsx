"use client";

import { useEffect, useRef, useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Card } from "@astryxdesign/core/Card";
import { DateInput, type DateInputProps } from "@astryxdesign/core/DateInput";
import { Heading } from "@astryxdesign/core/Heading";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Resumed } from "@/components/resumed";
import { SaveButton } from "@/components/save-button";
import { Screen } from "@/components/screen";
import { useSave } from "@/components/use-save";
import { fullDay } from "@/lib/days";
import { cn } from "@/lib/utils";
import { dropDraft, keepDraft, readDraft, storing } from "@/lib/ui/drafts";
import type { BodySettings } from "@/lib/vitals/types";
import { saveBodySettings } from "@/modules/body/actions";
import { formatRaceTime, parseRaceTime, RACE_DISTANCES } from "@/modules/body/format";
import { EQUIPMENT, equipmentOf, FULL_GYM, type Equipment } from "@/modules/body/lib/plan/equipment";
import { AWARDS, points, repsFor, runFor, type Result } from "@/modules/body/lib/plan/ippt";
import type { Goals } from "@/modules/body/lib/plan/schema";
import { saveTrainingGoals } from "@/modules/body/plan-actions";

type IsoDate = NonNullable<DateInputProps["value"]>;
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const NO_AWARD = "none";
const MOST_NOTES = 8000;
/** The quickest 2.4 km anyone has to type. */
const FASTEST_S = 300;
const NO_RACE = "none";
const RACES = [...RACE_DISTANCES, { value: NO_RACE, label: "No race" }];
const DRAFT = "training-goals";
const TARGETS = [...AWARDS.map((a) => ({ value: String(a.points), label: a.points === 90 ? a.label : `${a.label}, ${a.points} points` })), { value: NO_AWARD, label: "Not training for it" }];

/** As typed: `time` and `raceTime` aren't times until they're read. */
type Form = Goals & { time: string; has: Equipment; race: string; raceTime: string; raceDate: string | null };
const formOf = (goals: Goals, s: BodySettings): Form => ({
  ...goals,
  time: goals.runS ? formatRaceTime(goals.runS) : "",
  has: equipmentOf(goals.equipment),
  race: s.race_distance ?? NO_RACE,
  raceTime: s.race_target_s ? formatRaceTime(s.race_target_s) : "",
  raceDate: s.race_date,
});

/** What the plan is made for, and what it has to fit into. */
export function GoalsScreen({ goals, settings }: { goals: Goals; settings: BodySettings }) {
  const [form, setForm] = useState(() => formOf(goals, settings));
  const [tried, setTried] = useState(false);
  const [resumed, setResumed] = useState(false);
  const touched = useRef(false);
  const { error, pending, saved, save, setError } = useSave();
  const set = (change: Partial<Form>) => {
    touched.current = true;
    setError(null);
    setForm((was) => ({ ...was, ...change }));
  };

  // What was typed and not saved, from an earlier visit. The server can't know of it.
  useEffect(() => {
    const draft = readDraft<Form>(DRAFT);
    if (!draft) return;
    setForm((was) => ({ ...was, ...draft }));
    setResumed(true);
  }, []);
  useEffect(() => {
    if (touched.current) keepDraft(DRAFT, form);
  }, [form]);
  function startOver() {
    dropDraft(DRAFT);
    touched.current = false;
    setForm(formOf(goals, settings));
    setResumed(false);
    setError(null);
  }

  const { has, time, race, raceTime } = form;
  const run = time ? parseRaceTime(time, FASTEST_S) : null;
  const raceS = raceTime ? parseRaceTime(raceTime) : null;
  const racing = race !== NO_RACE;
  const raceWrong = racing && Boolean(raceTime) && !raceS;
  const unsaid = has === "some" && !form.equipment.trim();
  const tooLong = form.notes.length - MOST_NOTES;
  const { ipptTarget: target, ipptAge: age, pushUps, sitUps } = form;
  // Hidden with the rest of the IPPT, so it can't be what stops them saving.
  const wrong = target !== null && Boolean(time) && !run;
  /** Said by the button too, as what's wrong can be a screen away. */
  const stop = racing && !raceS ? `Write the race’s goal time as ${EXAMPLE[race] ?? "45:00"}, or pick No race.` : wrong ? "Write the 2.4 km time as 11:30." : tooLong > 0 ? "Your notes are too long." : !form.days.length ? "Pick at least one training day." : unsaid ? "Write what equipment you have at home." : null;

  async function store() {
    const race = { race_distance: racing ? (form.race as BodySettings["race_distance"]) : null, race_target_s: racing ? raceS : null, race_date: racing ? form.raceDate : null };
    const isNew = race.race_distance !== settings.race_distance || race.race_target_s !== settings.race_target_s || race.race_date !== settings.race_date;
    if (isNew) {
      const kept = await saveBodySettings(race);
      if (!kept.ok) return kept;
    }
    const { ipptTarget, ipptDate, ipptAge, notes, days, longestMinutes } = form;
    const equipment = has === "some" ? form.equipment : has === "gym" ? FULL_GYM : "";
    const result = await saveTrainingGoals({ ipptTarget, ipptDate, ipptAge, pushUps, sitUps, runS: run, notes, days, longestMinutes, equipment });
    if (result.ok) dropDraft(DRAFT);
    return result;
  }
  const result = age !== null && pushUps !== null && sitUps !== null && run ? { age, pushUps, sitUps, runS: run } : null;
  const missing = [age === null && "your age", pushUps === null && "push-ups", sitUps === null && "sit-ups", !run && "your 2.4 km time"].filter((m) => m !== false);
  return (
    <Screen>
      <Heading level={1}>Goals</Heading>
      {resumed && <Resumed form={DRAFT} what="These goals aren't saved yet." where="Plan" onStartOver={startOver} />}
      <form
        className="flex flex-col gap-6"
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (stop) return;
          save(() => storing(DRAFT, store), "/body/plan?goals=saved", { tick: true });
        }}
      >
        <section className="flex flex-col gap-3">
          <Heading level={2}>Race</Heading>
          <Card padding={4}>
            <div className="flex flex-col gap-3">
              <div className={cn("grid gap-3 [&>*]:min-w-0", racing && "grid-cols-2")}>
                <Selector label="Distance" options={RACES} value={race} onChange={(race) => set({ race })} />
                {racing && (
                  <TextInput
                    label="Goal time"
                    placeholder={EXAMPLE[race]}
                    value={raceTime}
                    onChange={(raceTime) => set({ raceTime })}
                    status={raceWrong || (tried && !raceS) ? { type: "error", message: `Write it as ${EXAMPLE[race] ?? "45:00"}` } : undefined}
                  />
                )}
              </div>
              {racing && (
                <DateInput
                  label="Race day"
                  isOptional
                  hasClear
                  width="100%"
                  format={fullDay}
                  value={(form.raceDate ?? undefined) as IsoDate | undefined}
                  onChange={(v) => set({ raceDate: v ?? null })}
                />
              )}
            </div>
          </Card>
        </section>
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
                  <NumberInput label="Age on test day" isIntegerOnly min={16} max={60} value={age} onChange={(v) => set({ ipptAge: v })} hasClear />
                  <fieldset aria-describedby="results-now" className="mt-1 flex min-w-0 flex-col gap-3 border-t border-border pt-4">
                    <legend className="float-left w-full">
                      <Text weight="semibold">Current results</Text>
                    </legend>
                    <Text id="results-now" type="supporting" color="secondary" className="-mt-2">
                      What you can do today, not your goal
                    </Text>
                    <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
                      <NumberInput label="Push-ups, 1 min" isIntegerOnly min={0} max={200} value={pushUps} onChange={(v) => set({ pushUps: v })} hasClear />
                      <NumberInput label="Sit-ups, 1 min" isIntegerOnly min={0} max={200} value={sitUps} onChange={(v) => set({ sitUps: v })} hasClear />
                    </div>
                    <TextInput
                      label="2.4 km run"
                      placeholder="11:30"
                      value={time}
                      onChange={(time) => set({ time })}
                      status={wrong ? { type: "error", message: "Write it as 11:30" } : undefined}
                    />
                  </fieldset>
                  {result ? (
                    <Score result={result} target={target} />
                  ) : (
                    missing.length < 4 && (
                      <Text type="supporting" color="secondary">
                        Add {list(missing)} to see your points
                      </Text>
                    )
                  )}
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
            rows={8}
            status={tooLong > 0 ? { type: "error", message: `${tooLong.toLocaleString("en")} characters too many. Leave out what no longer matters.` } : undefined}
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
              <Selector
                label="Equipment at home"
                options={[...EQUIPMENT]}
                value={has}
                onChange={(v) => set({ has: v as Equipment, ...(equipmentOf(form.equipment) === "gym" && { equipment: "" }) })}
              />
              {has === "some" && (
                <TextInput
                  label="What you have"
                  placeholder="Pull-up bar, two 10 kg dumbbells"
                  value={form.equipment}
                  onChange={(equipment) => set({ equipment })}
                  status={tried && unsaid ? { type: "error", message: "Write what you have, or pick No equipment" } : undefined}
                />
              )}
            </div>
          </Card>
        </section>
        {(error || (tried && stop)) && <Banner status="error" title={error ?? stop!} />}
        <SaveButton type="submit" label="Save goals" variant="primary" pending={pending} saved={saved} />
      </form>
    </Screen>
  );
}

const EXAMPLE: Record<string, string> = { "5k": "25:00", "10k": "50:00", half: "1:50:00", marathon: "4:00:00" };
const list = (words: string[]) => (words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : words[0]);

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
