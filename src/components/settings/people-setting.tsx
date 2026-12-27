"use client";

import { useState, useTransition } from "react";
import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { letInAction, takeOutAction } from "@/lib/people/actions";
import type { Person } from "@/lib/people/list";
import { explainFailure } from "@/lib/problems/browser";
import { toast } from "@/lib/toast";
import { Setting } from "./row";

const WHERE = { fixed: "Added in Railway", joined: "Using the app", new: "Hasn't signed in yet" };

/** For the owner only: who may use the app, who is asking to, and a box to add someone. */
export function PeopleSetting({ people, needsCode }: { people: Person[]; needsCode: boolean }) {
  const [email, setEmail] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const waiting = people.filter((p) => p.state === "waiting");
  const inside = people.filter((p) => p.state === "in");

  function run(work: () => ReturnType<typeof letInAction>, then: (email: string) => void, failed: (why: string) => void = (why) => toast.error(why)) {
    startTransition(async () => {
      const said = await work().catch((err) => ({ ok: false as const, error: explainFailure("Settings: people", err) }));
      if (said.ok) then(said.data);
      else failed(said.error);
    });
  }

  const letIn = (who: string) => run(() => letInAction(who), (added) => toast.success(`${added} can use the app now`));

  function add(e: React.FormEvent) {
    e.preventDefault();
    setProblem(null);
    run(
      () => letInAction(email),
      (added) => {
        setEmail("");
        toast.success(`${added} can use the app now`);
      },
      setProblem,
    );
  }

  const takeOut = (who: Person) =>
    run(
      () => takeOutAction(who.email),
      () =>
        toast(who.state === "waiting" ? `${who.email} turned down` : `${who.email} can't use the app any more`, {
          duration: 8_000,
          action: who.state === "in" ? { label: "Undo", onClick: () => letIn(who.email) } : undefined,
        }),
    );

  async function copyInvite(who: string) {
    const words = `You can use Doppelgänger now. Open ${window.location.origin}/signup and sign up with ${who}.${needsCode ? " I'll send you the invite code separately." : ""}`;
    try {
      await navigator.clipboard.writeText(words);
      toast.success("Invite copied. Paste it into a message to them.");
    } catch {
      toast.warning(`Couldn't copy it here. Ask them to open ${window.location.origin}/signup.`);
    }
  }

  return (
    <Setting id="people" wide>
      {waiting.length > 0 && (
        <div className="rounded-lg border border-border bg-muted p-3">
          <h4 className="text-sm font-medium">Waiting for you</h4>
          <p className="mt-0.5 text-xs text-muted-foreground">They&apos;ve signed up and tried to get in. Only let in people you know.</p>
          <ul className="mt-2 divide-y divide-border">
            {waiting.map((p) => (
              <li key={p.email} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-2 last:pb-0">
                <span className="min-w-0 text-sm [overflow-wrap:anywhere]">{p.email}</span>
                <span className="flex gap-2">
                  <Button size="sm" className="tap-area" disabled={busy} aria-label={`Let ${p.email} in`} onClick={() => letIn(p.email)}>
                    Let in
                  </Button>
                  <Button size="sm" className="tap-area" variant="ghost" disabled={busy} aria-label={`Turn ${p.email} down`} onClick={() => takeOut(p)}>
                    Turn down
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <form onSubmit={add} noValidate>
        <Label htmlFor="person-email">Their email address</Label>
        <div className="mt-1.5 flex gap-2">
          <Input
            id="person-email"
            type="email"
            inputMode="email"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="name@example.com"
            value={email}
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? "person-problem" : undefined}
            onChange={(e) => {
              setEmail(e.target.value);
              setProblem(null);
            }}
          />
          <Button type="submit" className="shrink-0" disabled={busy || !email.trim()}>
            <UserPlus className="h-4 w-4" />
            Add
          </Button>
        </div>
        {problem && (
          <p id="person-problem" role="alert" className="mt-1.5 text-sm text-destructive">
            {problem}
          </p>
        )}
      </form>

      {inside.length > 0 ? (
        <ul aria-label="People who can use the app" className="divide-y divide-border">
          {inside.map((p) => (
            <li key={p.email} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
              <span className="min-w-0">
                <span className="block text-sm [overflow-wrap:anywhere]">{p.email}</span>
                <span className="block text-xs text-muted-foreground">{p.fixed ? WHERE.fixed : p.joined ? WHERE.joined : WHERE.new}</span>
              </span>
              <span className="-mx-3 flex gap-1">
                {!p.joined && (
                  <Button size="sm" className="tap-area" variant="ghost" aria-label={`Copy an invite for ${p.email}`} onClick={() => void copyInvite(p.email)}>
                    Copy invite
                  </Button>
                )}
                {!p.fixed && (
                  <Button size="sm" className="tap-area" variant="ghost" disabled={busy} aria-label={`Remove ${p.email}`} onClick={() => takeOut(p)}>
                    Remove
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Only you, so far.</p>
      )}
      <p className="text-xs text-muted-foreground">Removing someone shuts them out straight away. What they kept in the app isn&apos;t deleted.{inside.some((p) => p.fixed) && " Anyone added in Railway can only be removed there."}</p>
    </Setting>
  );
}
