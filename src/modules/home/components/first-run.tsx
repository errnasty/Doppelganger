"use client";

import { useEffect, useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";
import { Screen } from "@/components/screen";
import { useSave } from "@/components/use-save";
import { count } from "@/lib/ui/count";
import { finishSetup } from "@/modules/home/actions";
import type { Sources } from "@/modules/home/lib/detect";
import { SourcePicker, type SourceChoices } from "./source-picker";

const SUGGESTED: Record<string, string[]> = {
  Running: ["running"],
  Cycling: ["cycling"],
  Swimming: ["swimming"],
  "Strength training": ["strength"],
  Reading: [],
  Writing: [],
  Programming: [],
  "Machine learning": [],
  Investing: [],
  Japanese: [],
  Guitar: [],
  Piano: [],
  Drawing: [],
  Cooking: [],
};

type Step = "install" | "name" | "skills" | "sources";
type InstallEvent = Event & { prompt: () => Promise<unknown> };

/** Create your double: a name, a few skills, and where their hours come from. */
export function FirstRun({ name: saved, choices }: { name: string | null; choices: SourceChoices }) {
  const { error, pending, save } = useSave();
  const [step, setStep] = useState<Step>("name");
  const [phone, setPhone] = useState<"iphone" | "android" | null>(null);
  const [install, setInstall] = useState<InstallEvent | null>(null);
  const [name, setName] = useState(saved ?? "");
  const [own, setOwn] = useState("");
  const [skills, setSkills] = useState<{ name: string; sources: Sources }[]>([]);

  // Reminders on an iPhone only work from the home screen, so that comes first.
  useEffect(() => {
    const installed = window.matchMedia("(display-mode: standalone)").matches;
    if (installed || !window.matchMedia("(pointer: coarse)").matches) return;
    setPhone(/iPhone|iPad|Macintosh/.test(navigator.userAgent) ? "iphone" : "android");
    setStep("install");
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstall(e as InstallEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  const has = (skill: string) => skills.some((s) => s.name.toLowerCase() === skill.toLowerCase());
  function toggle(skill: string) {
    setSkills((all) =>
      all.some((s) => s.name.toLowerCase() === skill.toLowerCase())
        ? all.filter((s) => s.name.toLowerCase() !== skill.toLowerCase())
        : [
            ...all,
            {
              name: skill,
              sources: {
                activities: choices.body ? (SUGGESTED[skill] ?? []) : [],
                tagIds: choices.tags.filter((t) => t.name.toLowerCase() === skill.toLowerCase()).map((t) => t.id),
              },
            },
          ],
    );
  }
  function addOwn() {
    const skill = own.trim().slice(0, 40);
    if (skill && !has(skill)) toggle(skill);
    setOwn("");
  }
  const picked = skills.length + (own.trim() && !has(own.trim()) ? 1 : 0);
  const finish = (chosen: typeof skills) => save(() => finishSetup({ name, skills: chosen }), "/home");
  const skip = <Button label="Skip for now" variant="ghost" isDisabled={pending} onClick={() => finish([])} />;

  return (
    <Screen>
      {error && <Banner status="error" title={error} />}

      {step === "install" && (
        <>
          <Title title="Put it on your home screen" text="It opens like an app, and the evening reminder needs it on an iPhone." />
          <Card padding={4}>
            {phone === "iphone" ? (
              <ol className="flex list-decimal flex-col gap-2 pl-5">
                <li>
                  <Text>Tap the Share button.</Text>
                </li>
                <li>
                  <Text>Choose Add to Home Screen.</Text>
                </li>
                <li>
                  <Text>Open Doppelgänger from there, sign in, and carry on.</Text>
                </li>
              </ol>
            ) : install ? (
              <Button label="Install" variant="primary" onClick={() => void install.prompt()} />
            ) : (
              <Text>Open your browser&apos;s menu and choose Install app or Add to Home screen.</Text>
            )}
          </Card>
          <Button label="Continue here" variant="secondary" onClick={() => setStep("name")} />
        </>
      )}

      {step === "name" && (
        <form
          className="flex flex-col gap-6"
          onSubmit={(e) => {
            e.preventDefault();
            setStep("skills");
          }}
        >
          <Title title="Create your double" text="It grows as you do. First, a name: yours, or one you like better." />
          <TextInput label="Name" isOptional value={name} onChange={(v) => setName(v.slice(0, 60))} />
          <div className="flex flex-col gap-2">
            <Button type="submit" label="Next" variant="primary" />
            {skip}
          </div>
        </form>
      )}

      {step === "skills" && (
        <>
          <Title title="What do you want to master?" text="Three to five is a good start. You can change them any time." />
          <div className="flex flex-wrap gap-2">
            {[...Object.keys(SUGGESTED), ...skills.map((s) => s.name).filter((n) => !(n in SUGGESTED))].map((s) => (
              <ToggleButton
                key={s}
                className="!border !border-solid !border-border aria-pressed:!border-brand"
                label={s} isPressed={has(s)} onPressedChange={() => toggle(s)} />
            ))}
          </div>
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              addOwn();
            }}
          >
            <div className="flex-1">
              <TextInput label="Something else" value={own} onChange={setOwn} />
            </div>
            <Button type="submit" label="Add" />
          </form>
          <div className="flex flex-col gap-2">
            <Button
              label={picked ? `Next with ${count(picked, "skill")}` : "Pick at least one"}
              variant="primary"
              isDisabled={!picked}
              onClick={() => {
                // Typed but not added yet still counts as picked.
                addOwn();
                setStep("sources");
              }}
            />
            <Button label="Back" variant="ghost" onClick={() => setStep("name")} />
            {skip}
          </div>
        </>
      )}

      {step === "sources" && (
        <>
          <Title
            title="Where do the hours come from?"
            text={
              choices.body && choices.tags.length
                ? "Link a skill to activities in Body or to tags in Mind and it counts by itself."
                : choices.body
                  ? "Link a skill to activities in Body and it counts by itself. For the rest, you log the time in a daily check-in."
                  : choices.tags.length
                    ? "Link a skill to tags in Mind and it counts by itself."
                    : "You log the time in a short daily check-in. Once you tag notes and articles in Mind, those can count by themselves."
            }
          />
          {skills.map((s) => (
            <section key={s.name} className="flex flex-col gap-3">
              <Heading level={2}>{s.name}</Heading>
              <SourcePicker
                skill={s.name}
                value={s.sources}
                choices={choices}
                onChange={(sources) => setSkills((all) => all.map((x) => (x.name === s.name ? { ...x, sources } : x)))}
              />
            </section>
          ))}
          <div className="flex flex-col gap-2">
            <Button label="Meet your double" variant="primary" isLoading={pending} onClick={() => finish(skills)} />
            <Button label="Back" variant="ghost" isDisabled={pending} onClick={() => setStep("skills")} />
          </div>
        </>
      )}
    </Screen>
  );
}

function Title({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex flex-col gap-1">
      <Heading level={1}>{title}</Heading>
      <Text color="secondary">{text}</Text>
    </div>
  );
}
