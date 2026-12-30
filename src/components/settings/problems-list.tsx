"use client";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CopyDetails } from "@/components/copy-details";
import { useTimezone } from "@/components/shell/timezone";
import { useSave } from "@/components/use-save";
import { openFeedback } from "@/lib/feedback/open";
import { clearProblemsAction } from "@/lib/problems/actions";
import { detailsText, type Details } from "@/lib/problems/browser";

type Problem = Details & { id: string; times: number };

export function ProblemsList({ problems }: { problems: Problem[] }) {
  const timeZone = useTimezone();
  const { error, pending, save } = useSave();
  if (!problems.length) {
    return <p className="text-sm text-muted-foreground">Nothing has gone wrong in the last 30 days.</p>;
  }
  const when = new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <CopyDetails label="Copy all" text={() => problems.map(detailsText).join("\n\n")} />
        <Button variant="outline" size="sm" disabled={pending} onClick={() => save(clearProblemsAction)}>
          Clear the list
        </Button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <ul className="space-y-3">
        {problems.map((p) => (
          <li key={p.id}>
            <Card className="space-y-2 p-4">
              <p className="text-xs text-muted-foreground">
                {when.format(p.at)} · {p.place}
                {p.times > 1 && ` · ${p.times} times`}
              </p>
              <p className="break-words text-sm">{p.message.replace(/ Reference \w+\.$/, "")}</p>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">Reference {p.code}</span>
                <span className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => openFeedback({ kind: "bug", code: p.code })}>
                    Report
                  </Button>
                  <CopyDetails text={() => detailsText(p)} />
                </span>
              </div>
              {p.detail && (
                <details className="text-xs">
                  <summary className="cursor-pointer text-muted-foreground">Technical details</summary>
                  <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap break-words rounded bg-muted p-3">
                    {detailsText(p)}
                  </pre>
                </details>
              )}
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
