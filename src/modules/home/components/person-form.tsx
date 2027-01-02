"use client";

import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { SaveButton } from "@/components/save-button";
import { useSave } from "@/components/use-save";
import { savePerson } from "@/modules/home/actions";
import type { Sex } from "@/modules/home/lib/world/norms";

const SEXES = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
];

export type Known = { birthYear: number; sex: Sex };

/** Who to compare with. Once that's known it is one line, until it is changed. */
export function PersonForm({ known }: { known: Known | null }) {
  const [open, setOpen] = useState(false);
  const [birthYear, setBirthYear] = useState<number | null>(known?.birthYear ?? null);
  const [sex, setSex] = useState<string | undefined>(known?.sex);
  const { error, pending, saved, save } = useSave();
  if (known && !open) {
    return (
      <div className="flex items-center justify-between gap-3">
        <Text color="secondary">
          Compared with {known.sex === "male" ? "men" : "women"} born in {known.birthYear}
        </Text>
        <Button label="Change" variant="ghost" className="-mr-3 shrink-0" onClick={() => setOpen(true)} />
      </div>
    );
  }
  return (
    <Card padding={4}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          save(() => savePerson({ birthYear: birthYear!, sex: sex as Sex }), () => setOpen(false), { tick: true });
        }}
      >
        {error && <Banner status="error" title={error} />}
        <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
          <NumberInput label="Birth year" placeholder="1995" isIntegerOnly formatValue={String} value={birthYear} onChange={setBirthYear} />
          <Selector label="Sex" placeholder="Choose" options={SEXES} value={sex} onChange={setSex} />
        </div>
        <Text type="supporting" color="secondary">
          The studies compare people by age and by these two. Only used for your points and rank.
        </Text>
        <div className="flex gap-2">
          <SaveButton type="submit" label={known ? "Save" : "Compare"} variant={known ? undefined : "primary"} pending={pending} saved={saved} />
          {known && <Button label="Cancel" variant="ghost" onClick={() => setOpen(false)} />}
        </div>
      </form>
    </Card>
  );
}
