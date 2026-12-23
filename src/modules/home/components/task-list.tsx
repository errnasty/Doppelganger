"use client";

import { useState } from "react";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { Checkbox } from "@/components/ui/checkbox";
import { useSave } from "@/components/use-save";
import { dayLabel } from "@/lib/days";
import { cn } from "@/lib/utils";
import type { HomeTask } from "@/modules/mind";

type Toggle = (input: { id: string; done: boolean }) => Promise<{ ok: true } | { ok: false; error: string }>;

/** Tasks to tick off. One that's done stays in its place, crossed out, so a slip can be put right. */
export function TaskList({ tasks: latest, today, toggle }: { tasks: HomeTask[]; today: string; toggle: Toggle }) {
  const [tasks] = useState(latest);
  const [done, setDone] = useState<string[]>([]);
  const { save, error } = useSave();
  const mark = (id: string, on: boolean) => setDone((now) => (on ? [...now, id] : now.filter((x) => x !== id)));
  function tick(id: string, on: boolean) {
    mark(id, on);
    save(async () => {
      const result = await toggle({ id, done: on }).catch((err) => {
        mark(id, !on);
        throw err;
      });
      if (result.ok) return { ok: true, data: null };
      mark(id, !on);
      return result;
    });
  }
  return (
    <>
      <ul className="divide-y divide-border">
        {tasks.map((t) => {
          const isDone = done.includes(t.id);
          const late = t.due !== null && t.due < today;
          return (
            <li key={t.id} className="flex items-start gap-3 px-4 py-3">
              <Checkbox className="mt-1" checked={isDone} onCheckedChange={(on) => tick(t.id, on === true)} aria-label={t.text} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className={cn("line-clamp-2", isDone && "text-muted-foreground line-through")}>{t.text}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {t.due && <span className={cn(late && !isDone && "text-warning")}>{t.due === today ? "Today" : `${late ? "Was due" : "Due"} ${dayLabel(t.due)}`}, </span>}
                  <Link href={t.href} color="inherit">
                    {t.from}
                  </Link>
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      {error && (
        <div role="alert" className="px-4 pb-3">
          <Text color="secondary">{error}</Text>
        </div>
      )}
    </>
  );
}
