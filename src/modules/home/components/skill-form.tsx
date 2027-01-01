"use client";

import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Screen } from "@/components/screen";
import { useConfirm } from "@/components/ui/app-dialogs";
import { SaveButton } from "@/components/save-button";
import { useSave } from "@/components/use-save";
import { saveSkill, stopSkill } from "@/modules/home/actions";
import type { Skill } from "@/modules/home/store";
import { StoppedSkills } from "./stopped-skills";
import { SourcePicker, type SourceChoices } from "./source-picker";

export function SkillForm({ skill, choices, stopped = [] }: { skill: Skill | null; choices: SourceChoices; stopped?: { id: string; name: string; minutes: number }[] }) {
  const confirm = useConfirm();
  const { error, pending, saved, save } = useSave();
  const [name, setName] = useState(skill?.name ?? "");
  const [sources, setSources] = useState(skill?.sources ?? { activities: [], tagIds: [] });

  async function stop(skill: Skill) {
    const sure = await confirm({
      title: `Stop tracking ${skill.name}?`,
      body: "Its hours are kept. You can resume it from Add a skill.",
      confirmLabel: "Stop tracking",
      destructive: true,
    });
    if (sure) save(() => stopSkill(skill.id), "/home");
  }

  return (
    <Screen>
      <Heading level={1}>{skill ? `Edit ${skill.name}` : "Add a skill"}</Heading>
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          save(() => saveSkill(skill?.id ?? null, { name, sources }), (id) => `/home/skills/${id}`, { tick: true });
        }}
      >
        {error && <Banner status="error" title={error} />}
        <div data-tour="skill-name">
          <TextInput label="Skill" placeholder="Guitar, running, Japanese…" value={name} onChange={setName} />
        </div>
        <div className="flex flex-col gap-3">
          <Heading level={2}>Sources</Heading>
          <SourcePicker skill="" value={sources} onChange={setSources} choices={choices} />
        </div>
        <SaveButton type="submit" data-tour="skill-save" label={skill ? "Save" : "Add skill"} variant="primary" pending={pending} saved={saved} />
        {skill && <Button label="Stop tracking" variant="ghost" isDisabled={pending} onClick={() => void stop(skill)} />}
      </form>
      <StoppedSkills skills={stopped} />
    </Screen>
  );
}
