"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronLeft, ChevronRight, ListChecks } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Link } from "@astryxdesign/core/Link";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Text } from "@astryxdesign/core/Text";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";
import { Collapse } from "@/components/collapse";
import { Blank } from "@/components/blank";
import { Hint } from "@/components/start/hint";
import { Screen } from "@/components/screen";
import { SaveButton } from "@/components/save-button";
import { useSave } from "@/components/use-save";
import { cn } from "@/lib/utils";
import { addDays, dayLabel } from "@/lib/days";
import { confirmDay } from "@/modules/home/actions";
import { duration } from "@/modules/home/format";
import type { loadCheckin } from "@/modules/home/queries";
import { flowsOf, pour } from "./pour";

const QUICK = [0, 15, 30, 60, 120];
const EDITABLE_DAYS = 7;

/** The day's hours, already counted. One tap confirms; a tap on a row changes it. */
export function CheckinScreen({ data, canRemind }: { data: Awaited<ReturnType<typeof loadCheckin>>; canRemind: boolean }) {
  const { day, today, rows, confirmed, reminder } = data;
  const router = useRouter();
  const { error, pending, saved, save } = useSave();
  const [edits, setEdits] = useState<Record<string, number>>({});
  const [open, setOpen] = useState<string | null>(null);
  const changed = Object.entries(edits)
    .filter(([id, m]) => rows.find((r) => r.skillId === id)?.minutes !== m)
    .map(([skillId, minutes]) => ({ skillId, minutes }));
  const when = day === today ? "today" : day === addDays(today, -1) ? "yesterday" : dayLabel(day);
  const go = (n: number) => router.push(`/home/check-in?day=${addDays(day, n)}`);

  if (!rows.length) {
    return (
      <Screen>
        <Heading level={1}>Check in</Heading>
        <Blank
          art="home"
          icon={ListChecks}
          title="Your day’s practice goes here"
          text="Add something you put time into. Each evening you confirm the hours with one tap, and they add up to levels."
          action={<Button label="Add a skill" variant="primary" href="/home/skills/new" />}
        />
      </Screen>
    );
  }
  return (
    <Screen>
      <div className="flex items-center justify-between gap-3">
        <Heading level={1}>Check in: {when}</Heading>
        <div className="flex">
          <IconButton
            label="Day before"
            variant="ghost"
            icon={<ChevronLeft className="h-4 w-4" />}
            isDisabled={day <= addDays(today, -EDITABLE_DAYS)}
            onClick={() => go(-1)}
          />
          <IconButton
            label="Day after"
            variant="ghost"
            icon={<ChevronRight className="h-4 w-4" />}
            isDisabled={day >= today}
            onClick={() => go(1)}
          />
        </div>
      </div>
      {error && <Banner status="error" title={error} />}
      <Hint id="check-in" />

      <Card padding={0}>
        <ul className="divide-y divide-border">
          {rows.map((r) => {
            const minutes = edits[r.skillId] ?? r.minutes;
            const isOpen = open === r.skillId;
            const set = (m: number) => setEdits((e) => ({ ...e, [r.skillId]: m }));
            return (
              <li key={r.skillId}>
                <button
                  type="button"
                  data-tour="skill-row"
                  aria-expanded={isOpen}
                  className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left"
                  onClick={() => setOpen(isOpen ? null : r.skillId)}
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <Text weight="semibold" maxLines={1}>
                      {r.name}
                    </Text>
                    {r.hasSource && minutes !== r.detected && (
                      <Text type="supporting" color="secondary">
                        Counted {duration(r.detected)}
                      </Text>
                    )}
                  </span>
                  <Text hasTabularNumbers color={minutes ? undefined : "secondary"}>
                    {minutes || r.hasSource ? duration(minutes) : "Add time"}
                  </Text>
                  <ChevronDown aria-hidden className={cn("h-4 w-4 text-muted-foreground transition-transform duration-200 ease-settle", isOpen && "rotate-180")} />
                </button>
                <Collapse open={isOpen}>
                  <div className="flex flex-col gap-3 px-4 pb-4 pt-1">
                    <div data-tour="minutes" className="flex flex-wrap gap-2">
                      {QUICK.map((m) => (
                        <ToggleButton
                          key={m}
                          label={m ? duration(m) : "None"}
                          isPressed={minutes === m}
                          onPressedChange={() => set(m)}
                        />
                      ))}
                    </div>
                    <NumberInput
                      label={`Or exact minutes for ${r.name}`}
                      units="min"
                      min={0}
                      max={480}
                      value={minutes}
                      onChange={(m) => set(m ?? 0)}
                    />
                  </div>
                </Collapse>
              </li>
            );
          })}
        </ul>
      </Card>

      <SaveButton
        label={confirmed ? "Save" : "Confirm"}
        data-tour="confirm"
        variant="primary"
        size="lg"
        pending={pending}
        saved={saved}
        onClick={() =>
          save(
            () => confirmDay(day, changed),
            () => {
              pour(flowsOf(rows.map((r) => ({ ...r, minutes: edits[r.skillId] ?? r.minutes }))));
              return "/home";
            },
            { tick: true },
          )
        }
      />
      {canRemind && reminder === null && (
        <Text color="secondary">
          Want a nudge in the evening? <Link href="/settings#reminder">Set a reminder</Link>
        </Text>
      )}
    </Screen>
  );
}
