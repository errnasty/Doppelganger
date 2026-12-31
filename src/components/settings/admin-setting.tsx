"use client";

import { useOptimistic, useTransition } from "react";
import Link from "next/link";
import { Switch } from "@astryxdesign/core/Switch";
import { Button } from "@/components/ui/button";
import { explainFailure } from "@/lib/problems/browser";
import { toast } from "@/lib/toast";
import { saveCountTabs } from "@/lib/visits/actions";
import { Setting } from "./row";

export function AdminSetting() {
  return (
    <Setting id="admin">
      <Button variant="outline" size="sm" className="tap-area" asChild>
        <Link href="/settings/admin">Open dashboard</Link>
      </Button>
    </Setting>
  );
}

/** For everyone else: what the owner can see of them, and the part they can turn off. */
export function SharedSetting({ counted }: { counted: boolean }) {
  const [on, show] = useOptimistic(counted);
  const [busy, startTransition] = useTransition();
  const save = (next: boolean) =>
    startTransition(async () => {
      show(next);
      const said = await saveCountTabs(next).catch((err) => ({ ok: false as const, error: explainFailure("Settings: tab totals", err) }));
      if (!said.ok) toast.error(said.error);
    });
  return (
    <Setting id="shared" wide>
      <p className="text-sm text-muted-foreground">
        The dashboard never shows your notes, reading, questions, health, money, skills or ranks. The owner also runs the database everything is kept in.
      </p>
      <Switch
        label="Count me in the tab totals"
        description="How many people used each tab in a week. Never next to your name."
        labelPosition="start"
        labelSpacing="spread"
        value={on}
        isDisabled={busy}
        onChange={save}
      />
    </Setting>
  );
}
