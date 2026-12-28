"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ListTodo } from "lucide-react";
import { Blank } from "@/components/blank";
import { Button } from "@/components/ui/button";
import { Collapse } from "@/components/collapse";
import { buzz } from "@/lib/ui/motion";
import { cn } from "@/lib/utils";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "@/lib/toast";
import { utcKey } from "@/modules/mind/lib/study/calendar";
import { useToday } from "@/modules/mind/components/study/use-today";
import { toggleTaskAction, type TaskRow } from "@/modules/mind/actions/tasks";

type Filter = "today" | "open" | "done" | "all";

/**
 * Bucket an open task by its due date relative to today. Due dates are date-only
 * values stored at UTC midnight, so compare calendar dates (UTC due vs the
 * user's local today) as YYYY-MM-DD strings — comparing raw timestamps shifts a
 * (due: 30th) task across the day boundary in the Americas.
 */
function bucketOf(due: Date | null, todayKey: string): "Overdue" | "Today" | "Upcoming" | "No date" {
  if (!due) return "No date";
  const dueKey = utcKey(new Date(due));
  if (dueKey < todayKey) return "Overdue";
  if (dueKey === todayKey) return "Today";
  return "Upcoming";
}

const BUCKET_ORDER = ["Overdue", "Today", "Upcoming", "No date"] as const;

export function TasksView({ tasks }: { tasks: TaskRow[] }) {
  const router = useRouter();
  const today = useToday();
  const inAWeek = utcKey(new Date(Date.parse(today) + 7 * 86_400_000));
  const [filter, setFilter] = useState<Filter>("open");
  const [, startTransition] = useTransition();
  // Optimistic done overrides so the checkbox flips instantly.
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});

  // Clear optimistic overrides once fresh server data arrives (router.refresh
  // re-renders with a new tasks array). Otherwise the map grows unbounded and a
  // stale override could mask an out-of-band server change to a task.
  useEffect(() => {
    setOverrides({});
  }, [tasks]);

  const withDone = useMemo(
    () => tasks.map((t) => ({ ...t, done: overrides[t.id] ?? t.done })),
    [tasks, overrides],
  );

  // One just ticked stays a moment, crossed out, and then folds away.
  const [leaving, setLeaving] = useState<Record<string, "struck" | "folding">>({});

  const visible = useMemo(() => {
    if (filter === "all") return withDone;
    if (filter === "done") return withDone.filter((t) => t.done);
    if (filter === "today")
      return withDone.filter((t) => (!t.done || leaving[t.id]) && bucketOf(t.dueDate, today) !== "Upcoming" && t.dueDate);
    return withDone.filter((t) => !t.done || leaving[t.id]); // "open"
  }, [withDone, filter, today, leaving]);

  const grouped = useMemo(() => {
    const m = new Map<string, typeof visible>();
    for (const t of visible) {
      const key = filter === "done" ? "Done" : bucketOf(t.dueDate, today);
      (m.get(key) ?? m.set(key, []).get(key)!).push(t);
    }
    return m;
  }, [visible, filter, today]);

  function toggle(t: (typeof withDone)[number]) {
    const next = !t.done;
    setOverrides((o) => ({ ...o, [t.id]: next }));
    const leave = (how?: "struck" | "folding") =>
      setLeaving(({ [t.id]: _, ...rest }) => (how ? { ...rest, [t.id]: how } : rest));
    if (next) {
      buzz();
      leave("struck");
      setTimeout(() => leave("folding"), 700);
      setTimeout(leave, 950);
    } else leave();
    startTransition(async () => {
      const r = await toggleTaskAction({ id: t.id, done: next });
      if (!r.ok) {
        setOverrides((o) => ({ ...o, [t.id]: t.done }));
        toast.error(r.error);
      } else {
        router.refresh();
      }
    });
  }

  const openCount = withDone.filter((t) => !t.done).length;

  return (
    <div className="mx-auto flex h-full max-w-2xl flex-col">
      <div className="border-b border-border px-6 py-4">
        <div className="flex items-end justify-between gap-3">
          <h1 className="editorial-display m-0 text-2xl leading-8 flex items-center gap-2">
            Tasks
          </h1>
          <div className="flex items-center rounded-md border border-border p-0.5 text-xs">
            {(["today", "open", "done", "all"] as Filter[]).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                // "today" shows overdue + today, so label it "Due" — calling it
                // "Today" while listing past-due items read as a mismatch.
                title={f === "today" ? "Due today or overdue" : undefined}
                className={cn(
                  "rounded px-2.5 py-1 transition-colors",
                  filter === f
                    ? "font-semibold text-brand"
                    : "text-muted-foreground hover:text-foreground",
                )}
                style={filter === f ? { background: "hsl(var(--brand) / 0.08)" } : undefined}
              >
                {{ today: "Due", open: "Open", done: "Done", all: "All" }[f]}{f === "open" && openCount > 0 && <span className="ml-1 tabular-nums opacity-70">{openCount}</span>}
              </button>
            ))}
          </div>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          From the checkboxes in your Directory notes
        </p>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-4">
        {visible.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
            <Blank
              art="mind"
              icon={ListTodo}
              title="Things to do go here"
              text="Write a line like this in any note, and it becomes a task with a date."
              action={<Button onClick={() => window.dispatchEvent(new CustomEvent("open-quick-capture"))}>Write a note</Button>}
            />
            <code className="rounded bg-muted px-2 py-1 text-sm">- [ ] Read chapter 3 (due: {inAWeek})</code>
          </div>
        ) : (
          BUCKET_ORDER.concat("Done" as never).map((bucket) => {
            const rows = grouped.get(bucket);
            if (!rows || rows.length === 0) return null;
            return (
              <div key={bucket} className="mb-6">
                <div className="editorial-section-row mb-2">
                  <span
                    className={cn(
                      "text-xs font-semibold",
                      bucket === "Overdue" ? "text-destructive" : "text-muted-foreground",
                    )}
                    style={bucket !== "Overdue" ? { color: "hsl(var(--brand))" } : undefined}
                  >
                    {bucket}
                  </span>
                  <span className="editorial-section-rule" />
                  <span className="text-2xs tabular-nums text-muted-foreground">{rows.length}</span>
                </div>
                <ul className="space-y-0.5">
                  {rows.map((t) => (
                    <li key={t.id}>
                      <Collapse open={leaving[t.id] !== "folding"}>
                      <div className="group flex items-start gap-3 rounded-md px-2 py-2 hover:bg-accent/50">
                      <div className="mt-0.5">
                        <Checkbox checked={t.done} onCheckedChange={() => toggle(t)} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div
                          className="text-sm leading-snug"
                        >
                          <span data-done={t.done} className={cn("struck", t.done && "text-muted-foreground")}>
                            {t.text}
                          </span>
                        </div>
                        <button
                          onClick={() => router.push(`/directory?item=${t.itemId}`)}
                          className="mt-0.5 truncate text-2xs text-muted-foreground hover:text-foreground hover:underline"
                        >
                          {t.itemTitle}
                          {t.dueDate && (
                            <span className="ml-2">
                              · due{" "}
                              {new Date(t.dueDate).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}
                            </span>
                          )}
                        </button>
                      </div>
                      </div>
                      </Collapse>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
