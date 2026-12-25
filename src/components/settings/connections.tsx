import Link from "next/link";
import { ChevronRight, CircleAlert, CircleCheck, CircleDashed, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Source } from "@/lib/sources";
import { Setting } from "./row";

export function ConnectionsLink() {
  return (
    <Setting id="connections">
      <Button size="sm" variant="outline" asChild>
        <Link href="/settings/connections">See connections</Link>
      </Button>
    </Setting>
  );
}

const STATES = {
  working: { Icon: CircleCheck, label: "Working", color: "text-success" },
  waiting: { Icon: Clock, label: "Waiting", color: "text-muted-foreground" },
  problem: { Icon: CircleAlert, label: "Needs a look", color: "text-warning" },
  off: { Icon: CircleDashed, label: "Not set up", color: "text-muted-foreground" },
} as const;

/** `timeZone` is the person's: a time written in the server's would change as the page starts. */
export function ConnectionList({ title, sources, timeZone }: { title: string; sources: Source[]; timeZone: string }) {
  const when = new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <ul aria-label={title} className="divide-y divide-border">
      {sources.map(({ id, name, state, at, says, href }) => {
        const { Icon, label, color } = STATES[state];
        return (
          <li key={id}>
            <Link href={href} className="-mx-3 flex items-start gap-3 rounded-lg px-3 py-3 transition-colors hover:bg-accent">
              <Icon aria-hidden className={`mt-0.5 h-4 w-4 shrink-0 ${color}`} />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <span className="text-sm font-medium">{name}</span>
                  <span className="text-xs text-muted-foreground">
                    {label}
                    {at && ` · last ${when.format(at)}`}
                  </span>
                </span>
                {says && <span className="mt-0.5 block text-sm text-muted-foreground">{says}</span>}
              </span>
              <ChevronRight aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
