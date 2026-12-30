"use client";

import { useState } from "react";
import { Copyable } from "@/components/copyable";
import { useTimezone } from "@/components/shell/timezone";
import { useConfirm } from "@/components/ui/app-dialogs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useSave } from "@/components/use-save";
import { makeKeyAction, removeKeyAction } from "@/lib/feedback/actions";

/** For the owner: lets Claude read the reports by itself. */
export function FeedbackKey({ state }: { state: { lastAt: Date | null } | null }) {
  const timeZone = useTimezone();
  const confirm = useConfirm();
  const { error, pending, save } = useSave();
  const [key, setKey] = useState<string | null>(null);

  async function make() {
    const sure = !state || (await confirm({ title: "Make a new key?", body: "The one Claude has now stops working.", confirmLabel: "Make a new key" }));
    if (sure) save(makeKeyAction, setKey);
  }
  const last = state?.lastAt && new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(state.lastAt);

  return (
    <Card className="space-y-3 p-4">
      <h2 className="text-sm font-medium">Let Claude read these</h2>
      {key ? (
        <>
          <p className="text-sm">Copy this key now. It&apos;s only shown once.</p>
          <Copyable text={key} />
          <p className="text-xs text-muted-foreground">Claude opens a secure box for it. Paste it there, never into the chat.</p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          {state
            ? last
              ? `Last read ${last}.`
              : "The key is made, and hasn't been used yet."
            : "With a key, Claude can read the reports, see their pictures and mark them as fixed. It opens nothing else in your account."}
        </p>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {!key && (
          <Button size="sm" variant="outline" disabled={pending} onClick={() => void make()}>
            {state ? "Make a new key" : "Make a key"}
          </Button>
        )}
        {(state || key) && (
          <Button size="sm" variant="ghost" disabled={pending} onClick={() => save(removeKeyAction, () => setKey(null))}>
            Remove the key
          </Button>
        )}
      </div>
    </Card>
  );
}
