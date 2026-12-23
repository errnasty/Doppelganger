"use client";

import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";
import { Screen } from "@/components/screen";
import { useSave } from "@/components/use-save";
import { finishWelcome } from "@/modules/start/actions";
import { useSample } from "./use-sample";

/** Skills to tap, and the workouts that count towards them by themselves. */
const SUGGESTED: Record<string, string[]> = {
  Running: ["running"],
  "Strength training": ["strength"],
  Cycling: ["cycling"],
  Swimming: ["swimming"],
  Reading: [],
  Writing: [],
  Spanish: [],
  Programming: [],
  Investing: [],
  Guitar: [],
  Piano: [],
  Drawing: [],
  Cooking: [],
};

type Props = {
  /** Null until they have given one. */
  name: string | null;
  body: boolean;
  /** Start at the first own step, for someone who comes from the sample. */
  own: boolean;
  /** Their own Home was set up before, and they asked to see this again. */
  again: boolean;
  /** The double of someone made up, so that there is something to see. */
  example: React.ReactNode;
};

/** What the app is, on one screen, and two ways in. The menus around it work all the while. */
export function Welcome({ name, body, own, again, example }: Props) {
  const [step, setStep] = useState<"hello" | "own">(own ? "own" : "hello");
  const sample = useSample();
  const skip = useSave();
  const busy = sample.busy || skip.pending;
  if (step === "own") return <FirstSkill name={name} body={body} onBack={own ? undefined : () => setStep("hello")} />;
  const error = sample.error ?? skip.error;
  return (
    <Screen wide>
      <div className="grid items-center gap-x-14 gap-y-6 lg:min-h-[70dvh] lg:grid-cols-2">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <Heading level={1} className="text-balance">
              A picture of you that grows as you do
            </Heading>
            <Text color="secondary">
              Doppelgänger brings your training, your notes and your money into one place, and shows how you’re coming along.
            </Text>
          </div>
          {error && <Banner status="error" title={error} />}
          <div className="flex flex-col gap-2">
            <Button label="Look around with sample data" variant="primary" isLoading={sample.busy} isDisabled={busy} onClick={sample.open} />
            <Button label="Start with my own" variant="secondary" isDisabled={busy} onClick={() => setStep("own")} />
            <Text type="supporting" color="secondary" className="pt-1">
              The sample is a made-up person’s runs, notes and spending. It’s kept apart from yours, and you can leave whenever you like.
            </Text>
            {again ? (
              <Button label="Back to Home" variant="ghost" href="/home" />
            ) : (
              <Button
                label="Skip"
                variant="ghost"
                isDisabled={busy}
                onClick={() => skip.save(() => finishWelcome({ name: "", skills: [] }), "/home")}
              />
            )}
          </div>
        </div>
        <figure className="m-0 flex flex-col gap-2">
          {example}
          <figcaption className="text-center text-sm text-muted-foreground">An example of what you’ll see on Home</figcaption>
        </figure>
      </div>
    </Screen>
  );
}

/** The one thing to do first with your own data. Nothing on it has to be filled in. */
function FirstSkill({ name: saved, body, onBack }: { name: string | null; body: boolean; onBack?: () => void }) {
  const { error, pending, save } = useSave();
  const [name, setName] = useState(saved ?? "");
  const [other, setOther] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const same = (a: string) => (b: string) => a.toLowerCase() === b.toLowerCase();
  const toggle = (skill: string) =>
    setPicked((all) => (all.some(same(skill)) ? all.filter((s) => !same(skill)(s)) : [...all, skill]));
  const typed = other.trim().slice(0, 40);
  // Typed but not added yet still counts.
  const skills = typed && !picked.some(same(typed)) ? [...picked, typed] : picked;
  function addTyped() {
    setPicked(skills);
    setOther("");
  }
  const finish = () =>
    save(
      () =>
        finishWelcome({
          name,
          skills: skills.map((s) => ({ name: s, sources: { activities: body ? (SUGGESTED[s] ?? []) : [], tagIds: [] } })),
        }),
      "/home",
    );
  return (
    <Screen>
      <div className="flex flex-col gap-1">
        <Heading level={1}>What do you want to get better at?</Heading>
        <Text color="secondary">Pick one or a few. The time you spend on each adds up to levels. You can change them any time.</Text>
      </div>
      {error && <Banner status="error" title={error} />}
      <div role="group" aria-label="Skills" className="flex flex-wrap gap-2">
        {[...Object.keys(SUGGESTED), ...picked.filter((s) => !(s in SUGGESTED))].map((s) => (
          <ToggleButton
            key={s}
            className="!border !border-solid !border-border aria-pressed:!border-brand"
            label={s}
            isPressed={picked.some(same(s))}
            onPressedChange={() => toggle(s)}
          />
        ))}
      </div>
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          addTyped();
        }}
      >
        <div className="flex-1">
          <TextInput label="Something else" value={other} onChange={setOther} />
        </div>
        <Button type="submit" label="Add" isDisabled={!typed} />
      </form>
      <form
        className="flex flex-col gap-6"
        onSubmit={(e) => {
          e.preventDefault();
          finish();
        }}
      >
        <TextInput label="What should we call you?" isOptional value={name} onChange={(v) => setName(v.slice(0, 60))} />
        <div className="flex flex-col gap-2">
          <Button type="submit" label={skills.length ? "Go to my Home" : "Go to Home without a skill"} variant="primary" isLoading={pending} />
          {onBack && <Button label="Back" variant="ghost" isDisabled={pending} onClick={onBack} />}
        </div>
      </form>
    </Screen>
  );
}
