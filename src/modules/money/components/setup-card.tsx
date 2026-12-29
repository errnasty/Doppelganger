"use client";

import { Check } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { skipStep } from "@/modules/money/actions";
import { useSave } from "@/components/use-save";

type Step = "done" | "todo" | "skipped" | "unavailable";
export type SetupState = { accounts: Step; import: Step; alerts: Step; broker: Step };

const STEPS = [
  { id: "accounts", title: "Add your accounts", why: "With what each holds today. About 3 minutes.", href: "/money/accounts/new", go: "Add an account" },
  { id: "import", title: "Bring in past months", why: "Your bank gives you a file, and the app sorts it. About 5 minutes, on a computer.", href: "/money/transactions/import", go: "Import from my bank" },
  { id: "alerts", title: "Let payments add themselves", why: "Your bank's emails do the work. About 10 minutes, with Gmail on a computer.", href: "/money/alerts", go: "Set up" },
  { id: "broker", title: "Connect your investments", why: "From IBKR, Tiger or moomoo, updated daily. Skip this if you have none.", href: "/money/investments", go: "Connect" },
] as const;

/** First-open setup. Goes away once every step is done or skipped. */
export function SetupCard({ state }: { state: SetupState }) {
  const { pending, save } = useSave();
  const steps = STEPS.filter((s) => state[s.id] !== "skipped" && state[s.id] !== "unavailable");
  const next = steps.find((s) => state[s.id] === "todo");
  if (!next) return null;
  return (
    <Card padding={4}>
      <div className="flex flex-col gap-4">
        <Heading level={2}>Set up Money</Heading>
        <ol className="flex flex-col gap-4">
          {steps.map((s, i) => {
            const done = state[s.id] === "done";
            return (
              <li key={s.id} className="flex gap-3">
                <span
                  aria-hidden
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border text-xs tabular-nums"
                >
                  {done ? <Check className="h-3.5 w-3.5" /> : i + 1}
                </span>
                <div className="flex min-w-0 flex-col gap-2">
                  <div className="flex flex-col">
                    <Text weight="semibold" color={done ? "secondary" : undefined}>
                      {s.title}
                      {done && <span className="sr-only"> (done)</span>}
                    </Text>
                    {!done && <Text color="secondary">{s.why}</Text>}
                  </div>
                  {s === next && (
                    <div className="flex gap-2">
                      <Button label={s.go} variant="primary" href={s.href} />
                      {s.id !== "accounts" && (
                        <Button
                          label="Skip"
                          variant="ghost"
                          isDisabled={pending}
                          onClick={() => save(() => skipStep(s.id as "import" | "alerts" | "broker"))}
                        />
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </Card>
  );
}
