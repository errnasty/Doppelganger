"use client";

import { useState, useTransition } from "react";
import { Card } from "@astryxdesign/core/Card";
import { Collapsible } from "@astryxdesign/core/Collapsible";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { explainFailure } from "@/lib/problems/browser";
import { toast } from "@/lib/toast";
import { weekOf } from "@/modules/body/lib/plan/words";
import { forgetPlanNote } from "@/modules/body/plan-actions";
import type { loadPlanChats } from "@/modules/body/queries";
import { Spoken } from "./plan-talk";

/** The chats about the plan before this week's, and the notes from them that every later one gets. */
export function PlanChatsScreen({ today, remembered, weeks }: Awaited<ReturnType<typeof loadPlanChats>>) {
  return (
    <Screen>
      <Heading level={1}>Earlier weeks</Heading>
      <Notes saved={remembered} />
      <section className="flex flex-col gap-3">
        <Heading level={2}>Chats</Heading>
        {weeks.length ? (
          weeks.map(({ week, messages }) => (
            <Card key={week} padding={4}>
              <Collapsible trigger={weekOf(week)} defaultIsOpen={false}>
                <div className="flex flex-col gap-5 pt-4">
                  {messages.map((m) => (
                    <Spoken key={m.id} message={m} today={today} />
                  ))}
                </div>
              </Collapsible>
            </Card>
          ))
        ) : (
          <Text color="secondary">Each week’s chat moves here when the week is over.</Text>
        )}
      </section>
    </Screen>
  );
}

function Notes({ saved }: { saved: string[] }) {
  const [notes, setNotes] = useState(saved);
  const [busy, startTransition] = useTransition();
  const change = (note: string, back: boolean) => forgetPlanNote(note, back).catch((err) => ({ ok: false as const, error: explainFailure("Training plan: notes", err) }));

  function forget(note: string) {
    startTransition(async () => {
      const said = await change(note, false);
      if (!said.ok) return void toast.error(said.error);
      setNotes((was) => was.filter((n) => n !== note));
      toast("Forgotten", {
        duration: 8_000,
        action: {
          label: "Undo",
          onClick: () =>
            void change(note, true).then((back) => {
              if (back.ok) setNotes((was) => [...was.filter((n) => n !== note), note]);
              else toast.error(back.error);
            }),
        },
      });
    });
  }

  return (
    <section className="flex flex-col gap-3">
      <Heading level={2}>Remembered</Heading>
      {notes.length ? (
        <Card padding={4}>
          <ul className="-my-2 divide-y divide-border">
            {notes.map((n) => (
              <li key={n} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0 [overflow-wrap:anywhere]">{n}</span>
                <Button size="sm" variant="ghost" className="-mr-3 shrink-0" disabled={busy} aria-label={`Forget: ${n}`} onClick={() => forget(n)}>
                  Forget
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <Text color="secondary">What matters from each week is noted here, and every later chat knows it.</Text>
      )}
    </section>
  );
}
