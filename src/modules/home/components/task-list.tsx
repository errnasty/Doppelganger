"use client";

import { useRef, useState } from "react";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { Collapse } from "@/components/collapse";
import { Checkbox } from "@/components/ui/checkbox";
import { useSave } from "@/components/use-save";
import { dayLabel } from "@/lib/days";
import { buzz } from "@/lib/ui/motion";
import { cn } from "@/lib/utils";
import type { HomeTask } from "@/modules/mind";

type Toggle = (input: { id: string; done: boolean }) => Promise<{ ok: true } | { ok: false; error: string }>;

/** How long one that's done stays, crossed out, so a slip can be put right. */
const STAY_MS = 4000;

/** Tasks to tick off. One that's done is crossed out, and folds away a little later. */
export function TaskList({ tasks: latest, today, toggle }: { tasks: HomeTask[]; today: string; toggle: Toggle }) {
  const [tasks] = useState(latest);
  const [done, setDone] = useState<string[]>([]);
  const [gone, setGone] = useState<string[]>([]);
  const list = useRef<HTMLUListElement>(null);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const { save, error } = useSave();

  function mark(id: string, on: boolean) {
    setDone((now) => (on ? [...now, id] : now.filter((x) => x !== id)));
    clearTimeout(timers.current.get(id));
    if (!on) return setGone((now) => now.filter((x) => x !== id));
    const fold = () => {
      // Not from under someone who is on it with the keyboard.
      if (list.current?.querySelector(`[data-task="${CSS.escape(id)}"] :focus-visible`)) wait();
      else setGone((now) => [...now, id]);
    };
    const wait = () => void timers.current.set(id, setTimeout(fold, STAY_MS));
    wait();
  }

  function tick(id: string, on: boolean) {
    mark(id, on);
    if (on) buzz();
    save(
      async () => {
        const result = await toggle({ id, done: on }).catch((err) => {
          mark(id, !on);
          throw err;
        });
        if (result.ok) return { ok: true, data: null };
        mark(id, !on);
        return result;
      },
      undefined,
      { quiet: true },
    );
  }
  return (
    <>
      <ul ref={list}>
        {tasks.map((t, i) => {
          const isDone = done.includes(t.id);
          const isFirst = tasks.slice(0, i).every((x) => gone.includes(x.id));
          const late = t.due !== null && t.due < today;
          return (
            <li key={t.id} data-task={t.id}>
              <Collapse open={!gone.includes(t.id)}>
                <div className={cn("flex items-start gap-3 px-4 py-3", !isFirst && "border-t border-border")}>
                  <Checkbox className="mt-1" checked={isDone} onCheckedChange={(on) => tick(t.id, on === true)} aria-label={t.text} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="line-clamp-2">
                      <span data-done={isDone} className={cn("struck", isDone && "text-muted-foreground")}>
                        {t.text}
                      </span>
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      {t.due && <span className={cn(late && !isDone && "text-warning")}>{t.due === today ? "Today" : `${late ? "Was due" : "Due"} ${dayLabel(t.due)}`}, </span>}
                      <Link href={t.href} color="inherit">
                        {t.from}
                      </Link>
                    </span>
                  </span>
                </div>
              </Collapse>
            </li>
          );
        })}
      </ul>
      {gone.length === tasks.length && (
        <p role="status" className="px-4 py-3 motion-safe:animate-appear">
          <Text color="secondary">All done here.</Text>
        </p>
      )}
      {error && (
        <div role="alert" className="px-4 pb-3">
          <Text color="secondary">{error}</Text>
        </div>
      )}
    </>
  );
}
