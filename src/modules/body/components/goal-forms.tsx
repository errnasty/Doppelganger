"use client";

import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { DateInput, type DateInputProps } from "@astryxdesign/core/DateInput";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { SaveButton } from "@/components/save-button";
import { useSave } from "@/components/use-save";
import { fullDay } from "@/lib/days";
import type { BodySettings } from "@/lib/vitals/types";
import { saveBodySettings } from "@/modules/body/actions";
import { formatRaceTime, parseRaceTime } from "@/modules/body/format";

/** Asked only of people without a scale that reports to Garmin. */
export function BodyweightForm({ settings }: { settings: BodySettings }) {
  const [weight, setWeight] = useState(settings.bodyweight_kg);
  const { error, pending, saved, save } = useSave();
  if (settings.bodyweight_source === "scale") {
    return (
      <Text color="secondary">
        Using {settings.bodyweight_kg} kg, the latest reading from your scale.
      </Text>
    );
  }
  return (
    <Card padding={4}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (weight) save(() => saveBodySettings({ bodyweight_kg: weight }), undefined, { tick: true });
        }}
      >
        {error && <Banner status="error" title={error} />}
        <div className="flex items-end gap-3">
          <div className="flex-1">
            <NumberInput
              label="Your bodyweight"
              description="Strength is measured against it. Update it when it changes."
              units="kg"
              min={25}
              max={300}
              step={0.5}
              value={weight}
              onChange={setWeight}
            />
          </div>
          {/* Never disabled: the number only commits when its field loses focus. */}
          <SaveButton type="submit" label="Save" pending={pending} saved={saved} />
        </div>
      </form>
    </Card>
  );
}

type IsoDate = NonNullable<DateInputProps["value"]>;

const DISTANCES = [
  { value: "5k", label: "5 km" },
  { value: "10k", label: "10 km" },
  { value: "half", label: "Half marathon" },
  { value: "marathon", label: "Marathon" },
];

export function RaceGoalForm({ settings }: { settings: BodySettings }) {
  const [distance, setDistance] = useState<string>(settings.race_distance ?? "10k");
  const [time, setTime] = useState(settings.race_target_s ? formatRaceTime(settings.race_target_s) : "");
  const { error, pending, saved, save } = useSave();
  const seconds = parseRaceTime(time);
  const [date, setDate] = useState(settings.race_date);
  const unchanged = distance === settings.race_distance && seconds === settings.race_target_s && date === settings.race_date;
  return (
    <Card padding={4}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (seconds) {
            save(
              () => saveBodySettings({ race_distance: distance as BodySettings["race_distance"], race_target_s: seconds, race_date: date }),
              undefined,
              { tick: true },
            );
          }
        }}
      >
        <Text weight="semibold">Race goal</Text>
        {error && <Banner status="error" title={error} />}
        <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
          <Selector label="Distance" options={DISTANCES} value={distance} onChange={setDistance} />
          <TextInput
            label="Goal time"
            placeholder="45:00"
            value={time}
            onChange={setTime}
            status={time && !seconds ? { type: "error", message: "Write it as 45:00 or 1:45:00" } : undefined}
          />
        </div>
        <DateInput
          label="Race day"
          isOptional
          hasClear
          width="100%"
          format={fullDay}
          value={(date ?? undefined) as IsoDate | undefined}
          onChange={(v) => setDate(v ?? null)}
        />
        <div className="flex gap-2">
          <SaveButton type="submit" label="Save goal" pending={pending} saved={saved} isDisabled={(!seconds || unchanged) && !saved} />
          {settings.race_distance && (
            <Button
              label="Remove goal"
              variant="ghost"
              isDisabled={pending}
              onClick={() => save(() => saveBodySettings({ race_distance: null, race_target_s: null, race_date: null }), () => { setTime(""); setDate(null); })}
            />
          )}
        </div>
      </form>
    </Card>
  );
}
