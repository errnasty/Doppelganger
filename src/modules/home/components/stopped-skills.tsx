"use client";

import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { useSave } from "@/components/use-save";
import { resumeSkill } from "@/modules/home/actions";
import { duration } from "@/modules/home/format";

/** Skills someone stopped, to pick up where they left off. */
export function StoppedSkills({ skills }: { skills: { id: string; name: string; minutes: number }[] }) {
  const { error, pending, save } = useSave();
  if (!skills.length) return null;
  return (
    <section className="flex flex-col gap-3">
      <Heading level={2}>Stopped skills</Heading>
      {error && <Banner status="error" title={error} />}
      <ul className="divide-y divide-border">
        {skills.map((s) => (
          <li key={s.id} className="flex min-h-11 items-center justify-between gap-3 py-2">
            <div className="flex min-w-0 flex-col">
              <Text maxLines={1}>{s.name}</Text>
              <Text color="secondary" hasTabularNumbers>
                {duration(s.minutes)}
              </Text>
            </div>
            <Button
              label="Resume"
              aria-label={`Resume ${s.name}`}
              isDisabled={pending}
              onClick={() => save(() => resumeSkill(s.id), `/home/skills/${s.id}`)}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
