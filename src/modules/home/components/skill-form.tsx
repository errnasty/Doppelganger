"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Screen } from "@/components/screen";
import { useConfirm } from "@/components/ui/app-dialogs";
import { useSave } from "@/components/use-save";
import { saveSkill, stopSkill } from "@/modules/home/actions";
import type { Skill } from "@/modules/home/store";
import { SourcePicker, type SourceChoices } from "./source-picker";

export function SkillForm({ skill, choices }: { skill: Skill | null; choices: SourceChoices }) {
  const router = useRouter();
  const confirm = useConfirm();
  const { error, pending, save } = useSave();
  const [name, setName] = useState(skill?.name ?? "");
  const [sources, setSources] = useState(skill?.sources ?? { activities: [], tagIds: [] });

  async function stop(skill: Skill) {
    const sure = await confirm({
      title: `Stop tracking ${skill.name}?`,
      body: "Its hours are kept. Add a skill with the same name to pick it up again.",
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
          save(() => saveSkill(skill?.id ?? null, { name, sources }), (id) => router.push(`/home/skills/${id}`));
        }}
      >
        {error && <Banner status="error" title={error} />}
        <TextInput label="Skill" placeholder="Guitar, running, Japanese…" value={name} onChange={setName} />
        <div className="flex flex-col gap-3">
          <Heading level={2}>Where the hours come from</Heading>
          <SourcePicker skill="" value={sources} onChange={setSources} choices={choices} />
        </div>
        <Button type="submit" label={skill ? "Save" : "Add skill"} variant="primary" isLoading={pending} />
        {skill && <Button label="Stop tracking" variant="ghost" isDisabled={pending} onClick={() => void stop(skill)} />}
      </form>
    </Screen>
  );
}
