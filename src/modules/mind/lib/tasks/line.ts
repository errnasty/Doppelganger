import { parseTasks } from "./parse";

/** A note with one more to-do at its end, joining the list that's there. */
export function withLine(content: string, { text, due }: { text: string; due: string | null }): string {
  // On one line, and without a due date of its own: that part is ours to write.
  const said = text.replace(/\(due:[^)]*\)/gi, " ").replace(/\s+/g, " ").trim();
  const line = `- [ ] ${said}${due ? ` (due: ${due})` : ""}`;
  const had = content.trimEnd();
  if (!had) return line;
  return `${had}${parseTasks(had.split("\n").at(-1)).length ? "\n" : "\n\n"}${line}`;
}
