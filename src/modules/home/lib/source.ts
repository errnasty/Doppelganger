import "server-only";
import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { daysBetween } from "@/lib/days";
import { lastRun } from "@/lib/jobs/lease";
import { todayFor } from "@/lib/profile/timezone";
import type { Source } from "@/lib/sources";
import { statSnapshots } from "@/modules/home/db/schema";
import { getSettings } from "@/modules/home/store";

/** The nightly record of someone's stats and levels, which nothing can fill in afterwards. */
export async function homeSources(userId: string): Promise<Source[]> {
  const [settings, today, run, [last]] = await Promise.all([
    getSettings(userId),
    todayFor(userId),
    lastRun("/api/cron/snapshot"),
    db.select({ day: statSnapshots.day }).from(statSnapshots).where(eq(statSnapshots.userId, userId)).orderBy(desc(statSnapshots.day)).limit(1),
  ]);
  const missed = last !== undefined && daysBetween(last.day, today) > 1;
  return [
    {
      id: "nightly",
      name: "Nightly stats and levels",
      state: !settings.setUpAt ? "off" : !last ? "waiting" : missed ? "problem" : "working",
      at: last ? (run?.succeededAt ?? null) : null,
      says: missed
        ? "Last night's stats weren't saved."
        : run && !run.done
          ? "The last try didn't finish. It's tried again by itself."
          : settings.setUpAt && !last
            ? "The first one is saved tonight."
            : null,
      href: "/home",
    },
  ];
}
