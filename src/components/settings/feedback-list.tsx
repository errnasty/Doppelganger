"use client";

import { useState } from "react";
import { Bug, Lightbulb } from "lucide-react";
import { CopyDetails } from "@/components/copy-details";
import { useTimezone } from "@/components/shell/timezone";
import { useConfirm } from "@/components/ui/app-dialogs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useSave } from "@/components/use-save";
import { answerReportAction, removeReportAction } from "@/lib/feedback/actions";
import type { Kind, State } from "@/lib/feedback/db";
import { openFeedback } from "@/lib/feedback/open";
import type { Report } from "@/lib/feedback/store";

const ICON = { bug: Bug, idea: Lightbulb };
const said = (kind: Kind, state: State) =>
  ({ new: "Sent", planned: "Being worked on", done: kind === "bug" ? "Fixed" : "Added", declined: "Not now" })[state];

/** One report as text, for a chat with whoever fixes it. */
const asText = (r: Report) =>
  [
    `${r.kind === "bug" ? "Bug" : "Idea"}, ${r.at.toISOString()}: ${r.said}`,
    `Screen: ${r.screen ?? "none"}, version ${r.version}, ${r.device ?? "device not known"}`,
    ...r.problems.map((p) => `Problem ${p.code} at ${p.at}, ${p.place}: ${p.message}${p.detail ? `\n${p.detail}` : ""}`),
  ].join("\n");

export function SendFeedback() {
  return (
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => openFeedback({ kind: "bug" })}>
        <Bug className="h-4 w-4" />
        Report a bug
      </Button>
      <Button variant="outline" onClick={() => openFeedback({ kind: "idea" })}>
        <Lightbulb className="h-4 w-4" />
        Suggest a feature
      </Button>
    </div>
  );
}

/** Reports, newest first. `owner` can say what became of each, and sees who sent it. */
export function FeedbackList({ reports, owner = false }: { reports: (Report & { email?: string | null; mine: boolean })[]; owner?: boolean }) {
  return (
    <ul className="space-y-3">
      {reports.map((r) => (
        <li key={r.id}>
          <One report={r} owner={owner} />
        </li>
      ))}
    </ul>
  );
}

function One({ report: r, owner }: { report: Report & { email?: string | null; mine: boolean }; owner: boolean }) {
  const timeZone = useTimezone();
  const confirm = useConfirm();
  const { error, pending, save } = useSave();
  const [large, setLarge] = useState(false);
  const Icon = ICON[r.kind];
  const day = new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(r.at);
  const open = r.state === "new" || r.state === "planned";
  const mark = (state: State) => save(() => answerReportAction({ id: r.id, state }));

  async function remove() {
    if (await confirm({ title: "Delete this report?", body: "Nobody will see it any more, and its picture goes too.", confirmLabel: "Delete", destructive: true })) {
      save(() => removeReportAction(r.id));
    }
  }

  return (
    <Card className="space-y-3 p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
          <Icon aria-hidden className="h-4 w-4 shrink-0" />
          <span className="[overflow-wrap:anywhere]">{[r.kind === "bug" ? "Bug" : "Idea", day, owner && !r.mine && r.email].filter(Boolean).join(" · ")}</span>
        </p>
        <span className={`shrink-0 text-xs font-medium ${r.state === "done" ? "text-success" : open ? "" : "text-muted-foreground"}`}>{said(r.kind, r.state)}</span>
      </div>
      <p className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{r.said}</p>
      {r.hasPicture && (
        <button type="button" onClick={() => setLarge(!large)} aria-expanded={large} aria-label={large ? "Show the picture smaller" : "Show the picture larger"} className="block">
          {/* eslint-disable-next-line @next/next/no-img-element -- private, so it can't go through the image server */}
          <img src={`/api/feedback/${r.id}/picture`} alt="" className={large ? "max-w-full rounded-md border border-border" : "h-24 w-24 rounded-md border border-border object-cover object-top"} />
        </button>
      )}
      {r.reply && <p className="rounded-md bg-muted p-3 text-sm [overflow-wrap:anywhere]">{r.reply}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {(owner || r.mine) && (
        <div className="flex flex-wrap gap-2">
          {owner && open && (
            <Button size="sm" className="tap-area" variant="outline" disabled={pending} onClick={() => mark("done")}>
              {r.kind === "bug" ? "Mark as fixed" : "Mark as added"}
            </Button>
          )}
          {owner && open && (
            <Button size="sm" className="tap-area" variant="ghost" disabled={pending} onClick={() => mark("declined")}>
              Not now
            </Button>
          )}
          {owner && !open && (
            <Button size="sm" className="tap-area" variant="ghost" disabled={pending} onClick={() => mark("planned")}>
              Open again
            </Button>
          )}
          {owner && <CopyDetails text={() => asText(r)} />}
          {r.mine && (
            <Button size="sm" className="tap-area" variant="ghost" disabled={pending} onClick={() => void remove()}>
              Delete
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}
