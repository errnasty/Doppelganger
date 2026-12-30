import { linkPictures } from "@/lib/ui/link-pictures";
import "server-only";
import { and, eq } from "drizzle-orm";
import { addDays, daysBetween } from "@/lib/days";
import { db } from "@/lib/db";
import { createDirectoryFolderAction, createNoteAction } from "@/modules/mind/actions/directory";
import { directoryFolders } from "@/modules/mind/db/schema";
import { RELEVANCE_FLOOR, retrieveFromDirectory } from "@/modules/mind/lib/ai/rag";
import { generateStudyPlan } from "@/modules/mind/lib/ai/study-plan";

const STUDY_FOLDER = "Study Plans";
const DEFAULT_DAYS = 28;
const DEFAULT_HOURS = 5;

async function studyFolder(userId: string): Promise<string | null> {
  const [existing] = await db
    .select({ id: directoryFolders.id })
    .from(directoryFolders)
    .where(and(eq(directoryFolders.userId, userId), eq(directoryFolders.name, STUDY_FOLDER)))
    .limit(1);
  if (existing) return existing.id;
  const made = await createDirectoryFolderAction(STUDY_FOLDER);
  return made.ok ? made.folderId : null;
}

/**
 * Writes a dated study plan and keeps it as a note. Its `(due: …)` checkboxes
 * become tasks and calendar entries like any other note's. Returns the note's id.
 */
export async function saveStudyPlan(
  userId: string,
  { goal, deadline, hours, today }: { goal: string; deadline: string | null; hours: number | null; today: string },
): Promise<{ ok: true; itemId: string } | { ok: false; error: string }> {
  const totalDays = deadline ? Math.max(7, daysBetween(today, deadline)) : DEFAULT_DAYS;
  // Their own items to weave in as [[wikilinks]]. A plan is still worth having without them.
  const related = await retrieveFromDirectory(userId, goal, 10, RELEVANCE_FLOOR).catch(() => []);
  const plan = await generateStudyPlan({
    goal,
    totalDays,
    hoursPerWeek: hours ?? DEFAULT_HOURS,
    deadlineISO: deadline,
    contextTitles: [...new Set(related.map((r) => r.title))],
  });

  const dueOn = (offset: number) => addDays(today, Math.min(Math.max(0, offset), totalDays));
  const byWeek = new Map<number, string[]>();
  for (const s of [...plan.sessions].sort((a, b) => a.dayOffset - b.dayOffset)) {
    const due = dueOn(s.dayOffset);
    const tail = s.link ? ` [[${s.link}]]` : s.gap ? " (gap)" : "";
    const week = Math.floor(daysBetween(today, due) / 7);
    byWeek.set(week, [...(byWeek.get(week) ?? []), `- [ ] ${s.review ? `Review: ${s.topic}` : s.topic} — ${s.focus} (due: ${due})${tail}`]);
  }
  const weeks = [...byWeek].map(([week, lines]) => `### Week ${week + 1}\n${lines.join("\n")}`).join("\n\n");
  const milestones = plan.milestones?.length ? `\n\n## Milestones\n${plan.milestones.map((m) => `- ${m.label} — ${dueOn(m.dayOffset)}`).join("\n")}` : "";
  return createNoteAction({ title: plan.title, content: linkPictures(`${plan.summary}\n\n## Schedule\n\n${weeks}${milestones}\n`), folderId: await studyFolder(userId) });
}
