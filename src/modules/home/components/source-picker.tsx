"use client";

import { MultiSelector } from "@astryxdesign/core/MultiSelector";
import { Text } from "@astryxdesign/core/Text";
import { ACTIVITY_OPTIONS } from "@/modules/home/lib/activities";
import type { Sources } from "@/modules/home/lib/detect";

export type SourceChoices = { tags: { id: string; name: string }[]; garmin: boolean };

/** Where a skill's hours come from. Nothing picked means they're typed in. */
export function SourcePicker({
  skill,
  value,
  onChange,
  choices,
}: {
  skill: string;
  value: Sources;
  onChange: (value: Sources) => void;
  choices: SourceChoices;
}) {
  const none = !value.activities.length && !value.tagIds.length;
  return (
    <div className="flex flex-col gap-3">
      {choices.garmin && (
        <MultiSelector
          label={skill ? `Garmin activities for ${skill}` : "Garmin activities"}
          isLabelHidden={Boolean(skill)}
          placeholder="Garmin activities"
          triggerDisplay="labels"
          hasSearch
          hasClear
          options={ACTIVITY_OPTIONS}
          value={value.activities}
          onChange={(activities) => onChange({ ...value, activities })}
        />
      )}
      {choices.tags.length > 0 && (
        <MultiSelector
          label={skill ? `Mind tags for ${skill}` : "Mind tags"}
          isLabelHidden={Boolean(skill)}
          placeholder="Mind tags"
          triggerDisplay="labels"
          hasSearch
          hasClear
          options={choices.tags.map((t) => ({ value: t.id, label: t.name }))}
          value={value.tagIds}
          onChange={(tagIds) => onChange({ ...value, tagIds })}
        />
      )}
      <Text type="supporting" color="secondary">
        {none
          ? "You'll log it in the check-in."
          : value.tagIds.length
            ? "Counts reading, flashcards and quizzes with these tags. You can still correct it."
            : "Counted for you. You can still correct it."}
      </Text>
    </div>
  );
}
