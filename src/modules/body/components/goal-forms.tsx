"use client";

import { useState, useTransition } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import type { BodySettings } from "@/lib/vitals/types";
import { saveBodySettings } from "@/modules/body/actions";
import { formatRaceTime, parseRaceTime } from "@/modules/body/format";

function useSave() {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const save = (input: Parameters<typeof saveBodySettings>[0], then?: () => void) =>
    startTransition(async () => {
      const result = await saveBodySettings(input);
      setError(result.ok ? null : result.error);
      if (result.ok) then?.();
    });
  return { error, pending, save };
}

/** Asked only of people without a scale that reports to Garmin. */
export function BodyweightForm({ settings }: { settings: BodySettings }) {
  const [weight, setWeight] = useState(settings.bodyweight_kg);
  const { error, pending, save } = useSave();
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
          if (weight) save({ bodyweight_kg: weight });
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
          <Button type="submit" label="Save" isLoading={pending} />
        </div>
      </form>
    </Card>
  );
}

const DISTANCES = [
  { value: "5k", label: "5 km" },
  { value: "10k", label: "10 km" },
  { value: "half", label: "Half marathon" },
  { value: "marathon", label: "Marathon" },
];

export function RaceGoalForm({ settings }: { settings: BodySettings }) {
  const [distance, setDistance] = useState<string>(settings.race_distance ?? "10k");
  const [time, setTime] = useState(settings.race_target_s ? formatRaceTime(settings.race_target_s) : "");
  const { error, pending, save } = useSave();
  const seconds = parseRaceTime(time);
  const unchanged = distance === settings.race_distance && seconds === settings.race_target_s;
  return (
    <Card padding={4}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (seconds) {
            save({ race_distance: distance as BodySettings["race_distance"], race_target_s: seconds });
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
        <div className="flex gap-2">
          <Button type="submit" label="Save goal" isLoading={pending} isDisabled={!seconds || unchanged} />
          {settings.race_distance && (
            <Button
              label="Remove goal"
              variant="ghost"
              isDisabled={pending}
              onClick={() => save({ race_distance: null, race_target_s: null }, () => setTime(""))}
            />
          )}
        </div>
      </form>
    </Card>
  );
}
