import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { jobRuns } from "@/lib/db/schema";
import { quietFor, type Source } from "@/lib/sources";

/** What ops/backup/backup.sh calls itself. It runs on its own, and writes down how it went. */
export const BACKUP = "backup";

/** The weekly copy of the whole database, for whoever runs the app. */
export async function backupSource(): Promise<Source> {
  const [run] = await db.select().from(jobRuns).where(eq(jobRuns.name, BACKUP));
  const at = run?.succeededAt ?? null;
  const late = quietFor(at, 8 * 24);
  return {
    id: "backup",
    name: "Weekly backup",
    state: !run ? "off" : late || !run.done ? "problem" : "working",
    at,
    says: !run
      ? "Everything is in one database, with no copy of it."
      : !run.done
        ? run.problem
        : late
          ? "There has been no new copy for more than a week."
          : null,
    href: "/settings?section=backup",
  };
}
